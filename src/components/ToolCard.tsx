import Link from "next/link";
import { CATEGORY_LABEL, toolPhoto, type Category } from "@/lib/labels";
import { ToolIcon, iconFor } from "./ToolIcon";

/** Photo-first tool card. The category icon animates on hover and keyboard focus. */
export function ToolCard({
  name,
  category,
  href,
  label,
  footer,
}: {
  name: string;
  category: Category;
  href: string;
  label: string;
  footer?: React.ReactNode;
}) {
  const photo = toolPhoto(name);
  const kind = iconFor(category, name);
  return (
    <Link href={href} className="t-card" aria-label={label}>
      <span className="t-photo">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- small local WebP files, sized by CSS
          <img src={photo} alt="" loading="lazy" decoding="async" />
        ) : (
          <span className="t-ic" style={{ width: 96, height: 96 }}>
            <ToolIcon kind={kind} size={60} />
          </span>
        )}
      </span>
      <span className="t-meta">
        <span className="t-name">{name}</span>
        <span className="t-cat">
          <span className="t-ic">
            <ToolIcon kind={kind} />
          </span>
          {CATEGORY_LABEL[category]}
        </span>
        {footer}
      </span>
    </Link>
  );
}
