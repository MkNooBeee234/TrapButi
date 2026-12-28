import "@fontsource-variable/inter";
import "@fontsource-variable/lora";
import "@fontsource-variable/noto-sans-devanagari";
import "./globals.css";

export const metadata = { title: "TrapButi" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
