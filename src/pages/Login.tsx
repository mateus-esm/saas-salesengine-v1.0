import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useTenantTheme } from "@/hooks/useTenantTheme";
import { AuthShell } from "@/components/brand/AuthShell";
import { RevFins } from "@/components/brand/RevFins";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { signIn, user } = useAuth();
  useTenantTheme();

  useEffect(() => {
    if (user) {
      navigate("/home");
    }
  }, [user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password) {
      toast.error("Por favor, preencha todos os campos.");
      return;
    }

    setIsLoading(true);

    const { error } = await signIn(email, password);

    if (error) {
      if (error.message.includes("Invalid login credentials")) {
        toast.error("E-mail ou senha incorretos.");
      } else if (error.message.includes("Email not confirmed")) {
        toast.error("Por favor, confirme seu e-mail antes de fazer login.");
      } else {
        toast.error("Erro ao fazer login. Tente novamente.");
      }
      setIsLoading(false);
    } else {
      toast.success("Login bem-sucedido!");
      navigate("/home");
    }
  };

  return (
    <AuthShell
      copilotState={isLoading ? "working" : "idle"}
      title="Entrar"
      description="Ligue o motor: seu time, o Rev Copilot e as automações estão esperando."
      footer={
        <>
          Primeiro acesso?{" "}
          <button type="button" className="text-primary hover:underline" onClick={() => navigate("/definir-senha")}>
            Defina sua senha
          </button>
          <span className="mx-2 text-border">·</span>
          <a className="hover:text-foreground" href="/termos">Termos</a>
          <span className="mx-2 text-border">·</span>
          <a className="hover:text-foreground" href="/privacidade">Privacidade</a>
        </>
      }
    >
      <form onSubmit={handleLogin} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email" className="font-medium">E-mail</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 bg-card"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password" className="font-medium">Senha</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 bg-card"
          />
        </div>
        <Button type="submit" className="h-11 w-full font-semibold" disabled={isLoading}>
          {isLoading ? <RevFins label="Entrando" className="text-primary-foreground" /> : "Entrar"}
        </Button>
      </form>
    </AuthShell>
  );
};

export default Login;