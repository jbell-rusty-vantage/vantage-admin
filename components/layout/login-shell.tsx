import { VantageMark } from "@/components/brand/brand-logo";

export function LoginShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="login-stage">
      <section className="login-card">
        <div className="login-brand"><VantageMark />Vantage</div>
        <h1>Welcome back</h1>
        <p>Sign in to Vantage Admin</p>
        {children}
      </section>
    </main>
  );
}
