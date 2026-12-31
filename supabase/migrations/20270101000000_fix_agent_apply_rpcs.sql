-- 16. Fix agent card apply RPCs
-- Replaces public.apply_agent_card with the same security invoker contract,
-- ownership checks and idempotent card locking as migration 15, plus:
--   * create_scene stores incoming blocks and status (draft when blocks exist),
--     clamps scene_number to the list length and never drops prose.
--   * update_scene clears visual_brief when the patch includes it.
--   * upsert_character clears visual_tag when the values include it as null.
--   * create_world links an unbound conversation to the new world.
--
-- Safe to run more than once in the Supabase SQL Editor.

create or replace function public.apply_agent_card(p_card_id uuid, p_action text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_card public.agent_cards%rowtype;
  v_uid uuid := auth.uid();
  v_result jsonb := '{}'::jsonb;
  v_payload jsonb;
  v_patch jsonb;
  v_values jsonb;
  v_project_id uuid;
  v_scene_id uuid;
  v_scene_number integer;
  v_order integer;
  v_char_id uuid;
  v_secret_id uuid;
  v_existing jsonb;
  v_new_canon jsonb;
  v_rule_id text;
  v_rule jsonb;
  v_idx integer := -1;
  v_new_project_id uuid;
  v_char jsonb;
  v_char_index integer := 0;
  v_char_ids jsonb := '{}'::jsonb;
  v_scene_blocks jsonb := '[]'::jsonb;
  v_scene_status text := 'beats';
  v_block jsonb;
  v_blocks jsonb;
  v_i integer;
  v_count integer;
  v_key text;
  v_value text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'code', 'unauthenticated');
  end if;
  if p_action is null or p_action not in ('approve', 'reject') then
    return jsonb_build_object('ok', false, 'code', 'bad_request');
  end if;

  select * into v_card
  from public.agent_cards c
  where c.id = p_card_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  -- Idempotent: any decided card returns its current state, never re-applies.
  if v_card.status <> 'pending' then
    return jsonb_build_object('ok', true, 'unchanged', true, 'card', to_jsonb(v_card));
  end if;

  if p_action = 'reject' then
    update public.agent_cards
    set status = 'rejected', decided_at = now()
    where id = p_card_id
    returning * into v_card;
    return jsonb_build_object('ok', true, 'card', to_jsonb(v_card));
  end if;

  v_payload := coalesce(v_card.payload, '{}'::jsonb);
  v_project_id := v_card.project_id;

  begin
    if v_card.tool_name = 'create_scene' then
      if v_project_id is null then
        raise exception 'create_scene needs an active project';
      end if;
      if not public.owns_project(v_project_id) then
        raise exception 'project not found';
      end if;
      v_key := trim(coalesce(v_payload->>'title', ''));
      v_value := trim(coalesce(v_payload->>'beat', ''));
      if v_key = '' or v_value = '' then
        raise exception 'title and beat are required';
      end if;
      if v_payload ? 'scene_number' and v_payload->>'scene_number' is not null then
        v_scene_number := greatest(1, (v_payload->>'scene_number')::integer);
        select count(*) + 1 into v_count
        from public.scenes
        where project_id = v_project_id;
        if v_scene_number > v_count + 1 then
          v_scene_number := v_count + 1;
        end if;
        v_order := v_scene_number - 1;
        update public.scenes
        set order_index = order_index + 1
        where project_id = v_project_id and order_index >= v_order;
      else
        select coalesce(max(order_index) + 1, 0)
        into v_order
        from public.scenes
        where project_id = v_project_id;
        v_scene_number := v_order + 1;
      end if;
      if v_payload ? 'blocks' and jsonb_typeof(v_payload->'blocks') = 'array' then
        v_scene_blocks := v_payload->'blocks';
      else
        v_scene_blocks := '[]'::jsonb;
      end if;
      v_scene_status := case
        when v_payload->>'status' in ('beats', 'draft', 'script', 'locked')
          then v_payload->>'status'
        else 'beats'
      end;
      if jsonb_array_length(v_scene_blocks) > 0 and v_scene_status = 'beats' then
        v_scene_status := 'draft';
      end if;
      insert into public.scenes (project_id, order_index, title, beat, summary, status, blocks)
      values (
        v_project_id,
        v_order,
        v_key,
        v_value,
        coalesce(v_payload->>'summary', ''),
        v_scene_status,
        v_scene_blocks
      )
      returning id into v_scene_id;
      v_result := jsonb_build_object(
        'scene_id', v_scene_id,
        'scene_number', v_scene_number,
        'action', 'created'
      );

    elsif v_card.tool_name = 'update_scene' then
      if v_project_id is null then
        raise exception 'update_scene needs an active project';
      end if;
      if not public.owns_project(v_project_id) then
        raise exception 'project not found';
      end if;
      v_scene_id := nullif(v_payload->>'scene_id', '')::uuid;
      v_patch := coalesce(v_payload->'patch', '{}'::jsonb);
      if v_scene_id is null then
        raise exception 'scene_id is required';
      end if;
      if v_patch ? 'status' and coalesce(v_patch->>'status', '') not in ('beats', 'draft', 'script', 'locked') then
        raise exception 'invalid scene status';
      end if;
      update public.scenes s
      set
        title = case when v_patch ? 'title' then coalesce(v_patch->>'title', '') else s.title end,
        beat = case when v_patch ? 'beat' then coalesce(v_patch->>'beat', '') else s.beat end,
        summary = case when v_patch ? 'summary' then coalesce(v_patch->>'summary', '') else s.summary end,
        status = case when v_patch ? 'status' then coalesce(v_patch->>'status', s.status) else s.status end,
        blocks = case when v_patch ? 'blocks' then coalesce(v_patch->'blocks', '[]'::jsonb) else s.blocks end,
        visual_brief = case when v_patch ? 'visual_brief' then nullif(v_patch->>'visual_brief', '') else s.visual_brief end
      where s.id = v_scene_id and s.project_id = v_project_id;
      if not found then
        raise exception 'scene not found';
      end if;
      v_result := jsonb_build_object(
        'scene_id', v_scene_id,
        'scene_number', coalesce((v_payload->>'scene_number')::integer, 0),
        'action', 'updated'
      );

    elsif v_card.tool_name = 'upsert_character' then
      if v_project_id is null then
        raise exception 'upsert_character needs an active project';
      end if;
      if not public.owns_project(v_project_id) then
        raise exception 'project not found';
      end if;
      v_values := coalesce(v_payload->'values', '{}'::jsonb);
      v_key := trim(coalesce(v_values->>'name', ''));
      if v_key = '' then
        raise exception 'character name is required';
      end if;
      if coalesce(v_values->>'role', 'other') not in ('protagonist', 'antagonist', 'ally', 'mentor', 'other') then
        raise exception 'invalid character role';
      end if;
      v_char_id := nullif(v_payload->>'character_id', '')::uuid;
      if v_char_id is not null then
        update public.characters
        set
          name = v_key,
          role = coalesce(v_values->>'role', 'other'),
          bio = coalesce(v_values->>'bio', ''),
          voice_card = coalesce(v_values->'voice_card', '{"style":"","vocabulary":"","tics":""}'::jsonb),
          appearance_prompt = coalesce(v_values->>'appearance_prompt', ''),
          visual_tag = case when v_values ? 'visual_tag' then nullif(v_values->>'visual_tag', '') else visual_tag end
        where id = v_char_id and project_id = v_project_id;
        if not found then
          raise exception 'character not found';
        end if;
        v_result := jsonb_build_object('character_id', v_char_id, 'action', 'updated');
      else
        select coalesce(max(sort_order) + 1, 0)
        into v_order
        from public.characters
        where project_id = v_project_id;
        insert into public.characters
          (project_id, name, role, bio, voice_card, appearance_prompt, sort_order)
        values (
          v_project_id,
          v_key,
          coalesce(v_values->>'role', 'other'),
          coalesce(v_values->>'bio', ''),
          coalesce(v_values->'voice_card', '{"style":"","vocabulary":"","tics":""}'::jsonb),
          coalesce(v_values->>'appearance_prompt', ''),
          v_order
        )
        returning id into v_char_id;
        v_result := jsonb_build_object('character_id', v_char_id, 'action', 'created');
      end if;

    elsif v_card.tool_name = 'upsert_world_rule' then
      if v_project_id is null then
        raise exception 'upsert_world_rule needs an active project';
      end if;
      if not public.owns_project(v_project_id) then
        raise exception 'project not found';
      end if;
      v_key := trim(coalesce(v_payload->>'key', ''));
      v_value := coalesce(v_payload->>'value', '');
      if v_key = '' or trim(v_value) = '' then
        raise exception 'key and value are required';
      end if;
      v_rule_id := nullif(v_payload->>'rule_id', '');
      select canon into v_new_canon
      from public.projects
      where id = v_project_id and owner_id = v_uid
      for update;
      if not found then
        raise exception 'project not found';
      end if;
      if v_new_canon is null or jsonb_typeof(v_new_canon) <> 'array' then
        v_new_canon := '[]'::jsonb;
      end if;
      v_idx := -1;
      v_count := jsonb_array_length(v_new_canon);
      if v_count > 0 then
        for v_i in 0 .. v_count - 1 loop
          if (v_rule_id is not null and coalesce(v_new_canon -> v_i ->> 'id', '') = v_rule_id)
             or coalesce(v_new_canon -> v_i ->> 'key', '') = v_key then
            v_idx := v_i;
            exit;
          end if;
        end loop;
      end if;
      if v_idx >= 0 then
        v_existing := (v_new_canon -> v_idx) || jsonb_build_object('value', v_value);
        v_new_canon := jsonb_set(v_new_canon, array[v_idx::text], v_existing, true);
        v_result := jsonb_build_object('action', 'updated', 'key', v_key);
      else
        v_rule := jsonb_build_object(
          'id', coalesce(v_rule_id, 'fact-' || gen_random_uuid()::text),
          'key', v_key,
          'value', v_value
        );
        v_new_canon := v_new_canon || jsonb_build_array(v_rule);
        v_result := jsonb_build_object('action', 'created', 'key', v_key);
      end if;
      update public.projects
      set canon = v_new_canon
      where id = v_project_id and owner_id = v_uid;
      if not found then
        raise exception 'project not found';
      end if;

    elsif v_card.tool_name = 'upsert_secret' then
      if v_project_id is null then
        raise exception 'upsert_secret needs an active project';
      end if;
      if not public.owns_project(v_project_id) then
        raise exception 'project not found';
      end if;
      v_values := coalesce(v_payload->'values', '{}'::jsonb);
      v_key := trim(coalesce(v_values->>'title', ''));
      v_value := coalesce(v_values->>'content', '');
      if v_key = '' or trim(v_value) = '' then
        raise exception 'secret title and content are required';
      end if;
      v_secret_id := nullif(v_payload->>'secret_id', '')::uuid;
      if v_secret_id is not null then
        update public.story_secrets
        set
          title = v_key,
          content = v_value,
          status = case when v_values->>'status' = 'revealed' then 'revealed' else 'hidden' end,
          reveal_scene_id = nullif(v_values->>'reveal_scene_id', '')::uuid
        where id = v_secret_id and project_id = v_project_id;
        if not found then
          raise exception 'secret not found';
        end if;
        v_result := jsonb_build_object('secret_id', v_secret_id, 'action', 'updated');
      else
        insert into public.story_secrets (project_id, title, content, status, reveal_scene_id)
        values (
          v_project_id,
          v_key,
          v_value,
          case when v_values->>'status' = 'revealed' then 'revealed' else 'hidden' end,
          nullif(v_values->>'reveal_scene_id', '')::uuid
        )
        returning id into v_secret_id;
        v_result := jsonb_build_object('secret_id', v_secret_id, 'action', 'created');
      end if;

    elsif v_card.tool_name = 'create_world' then
      v_key := trim(coalesce(v_payload->>'title', ''));
      v_value := trim(coalesce(v_payload->>'logline', ''));
      if v_key = '' or v_value = '' then
        raise exception 'title and logline are required';
      end if;
      v_new_project_id := gen_random_uuid();
      insert into public.projects
        (id, owner_id, title, logline, genre, tone, language_mode, canon, summary, style_lock)
      values (
        v_new_project_id,
        v_uid,
        v_key,
        v_value,
        coalesce(nullif(v_payload->>'genre', ''), 'scifi'),
        coalesce(nullif(v_payload->>'tone', ''), 'dark'),
        case when v_payload->>'language_mode' in ('ar', 'en', 'mixed') then v_payload->>'language_mode' else 'mixed' end,
        coalesce(v_payload->'canon', '[]'::jsonb),
        coalesce(v_payload->>'summary', ''),
        coalesce(v_payload->'style_lock', '{"palette":[],"descriptor":"","negative":""}'::jsonb)
      );

      if v_payload ? 'characters' and jsonb_typeof(v_payload->'characters') = 'array' then
        v_count := jsonb_array_length(v_payload->'characters');
        v_char_index := 0;
        if v_count > 0 then
          for v_i in 0 .. v_count - 1 loop
            v_char := v_payload->'characters'->v_i;
            if coalesce(trim(v_char->>'name'), '') <> '' then
              v_char_id := gen_random_uuid();
              insert into public.characters
                (id, project_id, name, role, bio, voice_card, appearance_prompt, sort_order)
              values (
                v_char_id,
                v_new_project_id,
                trim(v_char->>'name'),
                case when v_char->>'role' in ('protagonist', 'antagonist', 'ally', 'mentor', 'other')
                  then v_char->>'role' else 'other' end,
                coalesce(v_char->>'bio', ''),
                coalesce(v_char->'voice_card', '{"style":"","vocabulary":"","tics":""}'::jsonb),
                coalesce(v_char->>'appearance_prompt', ''),
                v_char_index
              );
              v_char_ids := v_char_ids || jsonb_build_object(trim(v_char->>'name'), v_char_id::text);
              v_char_index := v_char_index + 1;
            end if;
          end loop;
        end if;
      end if;

      if v_payload ? 'opening_scene' and jsonb_typeof(v_payload->'opening_scene') = 'object' then
        v_existing := v_payload->'opening_scene';
        v_blocks := coalesce(v_existing->'blocks', '[]'::jsonb);
        v_scene_blocks := '[]'::jsonb;
        if jsonb_typeof(v_blocks) = 'array' then
          v_count := jsonb_array_length(v_blocks);
          if v_count > 0 then
            for v_i in 0 .. v_count - 1 loop
              v_block := v_blocks->v_i;
              if jsonb_typeof(v_block) = 'object' then
                v_block := v_block || jsonb_build_object(
                  'id', coalesce(nullif(v_block->>'id', ''), 'blk-' || gen_random_uuid()::text),
                  'type', case when v_block->>'type' in ('action', 'dialogue', 'parenthetical', 'transition')
                    then v_block->>'type' else 'action' end,
                  'text', coalesce(v_block->>'text', '')
                );
                if coalesce(v_block->>'speaker_name', '') <> ''
                   and v_char_ids ? (v_block->>'speaker_name') then
                  v_block := v_block || jsonb_build_object(
                    'character_id', v_char_ids ->> (v_block->>'speaker_name')
                  );
                end if;
                v_scene_blocks := v_scene_blocks || jsonb_build_array(v_block);
              end if;
            end loop;
          end if;
        end if;
        insert into public.scenes
          (project_id, order_index, title, beat, summary, status, blocks, language_hint)
        values (
          v_new_project_id,
          0,
          coalesce(nullif(trim(v_existing->>'title'), ''), 'المشهد الأول'),
          coalesce(v_existing->>'beat', ''),
          '',
          case when jsonb_array_length(v_scene_blocks) > 0 then 'draft' else 'beats' end,
          v_scene_blocks,
          case when v_payload->>'language_mode' in ('ar', 'en', 'mixed') then v_payload->>'language_mode' else 'mixed' end
        );
      end if;

      -- An unbound brainstorm conversation adopts the world it just created so
      -- reloading the chat never detaches it.
      update public.agent_conversations
      set project_id = v_new_project_id
      where id = v_card.conversation_id and project_id is null;

      v_result := jsonb_build_object(
        'project_id', v_new_project_id,
        'title', v_key,
        'action', 'created'
      );

    else
      raise exception 'Unsupported card tool: %', v_card.tool_name;
    end if;

    update public.agent_cards
    set status = 'applied', result = v_result, error = null, decided_at = now()
    where id = p_card_id
    returning * into v_card;

    return jsonb_build_object('ok', true, 'card', to_jsonb(v_card));

  exception
    when others then
      update public.agent_cards
      set status = 'failed', result = null,
          error = 'تعذّر تنفيذ هذه البطاقة. حاول مرة أخرى.',
          decided_at = now()
      where id = p_card_id
      returning * into v_card;
      return jsonb_build_object(
        'ok', false,
        'code', 'failed',
        'error', 'تعذّر تنفيذ هذه البطاقة. حاول مرة أخرى.',
        'card', to_jsonb(v_card)
      );
  end;
end;
$$;

revoke all on function public.apply_agent_card(uuid, text) from public, anon;
grant execute on function public.apply_agent_card(uuid, text) to authenticated;

notify pgrst, 'reload schema';
