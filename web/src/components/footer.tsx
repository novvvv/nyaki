import Link from "next/link";

const links = [
  { href: "/word-books", label: "내 단어장" },
  {
    href: "https://blog.naver.com/doidev",
    label: "블로그",
    external: true,
  },
  { href: "/pricing", label: "요금제" },
  { href: "/mac", label: "맥 앱" },
  { href: "/terms", label: "이용약관" },
  { href: "/privacy", label: "개인정보처리방침" },
] as const;

export function Footer() {
  return (
    // nyaki-band — 다크에서도 어두운 띠로 둔다(globals.css)
    <footer className="nyaki-band w-full bg-ink text-cream">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-16 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-serif text-2xl font-bold">Nyaki</p>
          <p className="mt-2 max-w-xs text-sm text-cream/60">
            Nyaki 웹 단어 편집기
          </p>
        </div>

        <div>
          <p className="text-sm text-cream/60">바로가기</p>
          <ul className="mt-3 space-y-2">
            {links.map((link) =>
              "external" in link && link.external ? (
                <li key={link.href}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-cream/80 transition-colors hover:text-cream"
                  >
                    {link.label}
                  </a>
                </li>
              ) : (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-cream/80 transition-colors hover:text-cream"
                  >
                    {link.label}
                  </Link>
                </li>
              ),
            )}
          </ul>
        </div>
      </div>

      <div className="border-t border-cream/10 px-6 py-5 text-center text-xs text-cream/60">
        © {new Date().getFullYear()}
      </div>
    </footer>
  );
}
