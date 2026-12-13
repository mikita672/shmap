import { NoteCard } from "@/components/ui/note-card";
import { cn } from "@/lib/utils";

export interface ProfileUnavailableCardProps {
  className?: string;
}

export function ProfileUnavailableCard({
  className,
}: ProfileUnavailableCardProps) {
  return (
    <NoteCard
      className={cn("self-stretch", className)}
      title="This profile isn't available"
      description="The account may have been deleted, or the link is broken"
    />
  );
}
