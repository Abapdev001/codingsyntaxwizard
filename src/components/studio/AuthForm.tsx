import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
export function AuthForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [signup, setSignup] = useState(true);
  const navigate = useNavigate();
  return (
    <div className="space-y-4">
      <Button
        variant="outline"
        className="w-full"
        onClick={async () => {
          const r = await lovable.auth.signInWithOAuth("google", {
            redirect_uri: window.location.origin + "/auth",
          });
          if (r.error) toast.error(r.error.message);
        }}
      >
        Continue with Google
      </Button>
      <div className="text-center text-xs text-muted-foreground">or continue with email</div>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const r = signup
              ? await supabase.auth.signUp({
                  email,
                  password,
                  options: { emailRedirectTo: window.location.origin + "/auth" },
                })
              : await supabase.auth.signInWithPassword({ email, password });
            if (r.error) throw r.error;
            if (r.data.session) await navigate({ to: "/dashboard" });
            else toast.success("Check your email to confirm your account.");
          } catch (error) {
            toast.error((error as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <input
          aria-label="Email"
          type="email"
          required
          maxLength={255}
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="studio-field"
        />
        <input
          aria-label="Password"
          type="password"
          required
          minLength={8}
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="studio-field"
        />
        <Button className="w-full" disabled={busy}>
          {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
        </Button>
      </form>
      <Button variant="link" className="w-full" onClick={() => setSignup(!signup)}>
        {signup ? "Already have an account? Sign in" : "Create an account"}
      </Button>
    </div>
  );
}
