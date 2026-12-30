import "./globals.css";
import AppShell from "@/components/AppShell";

export const metadata = {
  title: "PR Fitness Gym — Desktop Management Suite",
  description:
    "Offline-first desktop gym management application for PR Fitness Gym: members, billing, referrals, attendance, trainers, classes, and expenses.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
