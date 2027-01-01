import { SearchX } from "lucide-react";
import { Empty } from "@/components/app/bits";
export default function NotFound() {
  return <div className="panel"><Empty as="h1" icon={SearchX} title="We could not find that">It may have been deleted, or it is not shared with you. Ask your project team if you expected to see it.</Empty></div>;
}
