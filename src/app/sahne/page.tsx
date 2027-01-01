import { StageScreen } from "@/components/StageScreen";

export default async function Sahne({ searchParams }: { searchParams: Promise<{ bg?: string }> }) {
  const { bg } = await searchParams;
  return <StageScreen bg={bg === "seffaf" || bg === "yesil" ? bg : "koyu"} />;
}
