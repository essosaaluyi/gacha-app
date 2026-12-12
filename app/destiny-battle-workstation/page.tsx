import type { Metadata } from "next";
import DestinyBattleWorkstation from "./DestinyBattleWorkstation";

export const metadata: Metadata = {
  title: "DESTINY BATTLE | ワークステーション",
};

export default function Page() {
  return <DestinyBattleWorkstation />;
}
