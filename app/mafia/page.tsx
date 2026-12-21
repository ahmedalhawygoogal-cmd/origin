import type { Metadata } from "next";
import { MafiaGame } from "@/components/mafia/mafia-game";

export const metadata: Metadata = {
  title: "مافيا الذكاء الاصطناعي",
  description: "جولة مافيا عربية سريعة مع شخصيات ذكاء اصطناعي بلهجات مختلفة داخل Origin.",
};

export default function MafiaPage() {
  return <MafiaGame />;
}
