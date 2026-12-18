import Link from "next/link";
import { GraduationCap } from "lucide-react";
export function Brand() {
  return (
    <Link prefetch={false} href="/" className="brand">
      <GraduationCap size={38} strokeWidth={2.4} />
      ClubSync
    </Link>
  );
}
