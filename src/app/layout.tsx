import "./globals.css";
export const metadata = {
  title: "ClubSync | Campus clubs & events",
  icons: { icon: "/cap.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
