import { legacyStudioDisabledResponse } from "@/lib/aiServer";
import { cardResponse } from "@/lib/cardServer";
export async function POST(request: Request) {
  const disabled = legacyStudioDisabledResponse();
  if (disabled) return disabled;
  return cardResponse(request, false);
}
