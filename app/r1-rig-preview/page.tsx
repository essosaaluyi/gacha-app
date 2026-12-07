import type { Metadata } from "next";
import R1Preview from "./R1Preview";

export const metadata: Metadata = {
  title: "R1 待機モーション | Gacha Battle",
};

export default function R1RigPreviewPage() {
  return <R1Preview />;
}
