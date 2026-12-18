import { useEffect } from "react";

interface SeoHeadProps {
  title: string;
  description: string;
  path: string;
  indexable?: boolean;
}

export function SeoHead({ title, description, path, indexable = false }: SeoHeadProps) {
  useEffect(() => {
    document.title = title;

    const ensureMeta = (name: string, content: string) => {
      let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
      if (!el) {
        el = document.createElement("meta");
        el.name = name;
        document.head.appendChild(el);
      }
      el.content = content;
    };

    ensureMeta("description", description);
    ensureMeta("robots", indexable ? "index, follow" : "noindex, nofollow");

    const siteUrl = (import.meta.env.VITE_SITE_URL || "https://annasetu-azure.vercel.app").replace(
      /\/+$/,
      ""
    );
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = `${siteUrl}${path}`;
  }, [title, description, path, indexable]);

  return null;
}
