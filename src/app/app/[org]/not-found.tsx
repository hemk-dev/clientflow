import { SearchX } from "lucide-react";
import { Empty } from "@/components/app/bits";
export default function NotFound() {
  return <div className="panel"><Empty as="h1" icon={SearchX} title="We could not find that">It may have been deleted, or your role does not include it. Ask an admin if you think you should have access.</Empty></div>;
}
