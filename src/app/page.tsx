import { ToastProvider } from "@/components/ui/primitives";
import { AppShell } from "@/components/AppShell";

export default function HomePage() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
