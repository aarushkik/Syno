import { App } from "@/components/App";
import { devMenuEnabled } from "@/lib/providers";

export const dynamic = "force-dynamic";

export default function Page() {
  return <App devMenu={devMenuEnabled()} />;
}
