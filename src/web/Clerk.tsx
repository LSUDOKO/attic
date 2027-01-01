import { ClerkProvider, SignIn, useAuth, useClerk } from "@clerk/react";
import { type ReactNode, useEffect, useState } from "react";
import { call, Problem, Waiting } from "./parts";

/** Loaded only on the owner's page, so visitors never download it. */
export default function ClerkGate({ publishableKey, children }: { publishableKey: string; children: ReactNode }) {
  return (
    <ClerkProvider publishableKey={publishableKey} telemetry={false} afterSignOutUrl="/owner" signInFallbackRedirectUrl="/owner" signUpFallbackRedirectUrl="/owner">
      <Gate>{children}</Gate>
    </ClerkProvider>
  );
}

function Gate({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { signOut } = useClerk();
  const [state, setState] = useState<"asking" | "owner" | "stranger">("asking");
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (isLoaded) return;
    const timer = setTimeout(() => setLate(true), 10_000);
    return () => clearTimeout(timer);
  }, [isLoaded]);
  useEffect(() => {
    if (!isSignedIn) return;
    setState("asking");
    getToken()
      .then((token) => call("/api/session", { method: "POST", headers: { authorization: `Bearer ${token}` } }))
      .then(() => setState("owner"), () => setState("stranger"));
  }, [isSignedIn, userId]);

  const leave = async () => {
    await call("/api/session", { method: "DELETE" }).catch(() => {});
    await signOut();
  };
  if (!isLoaded) return late ? <Problem>The sign-in service can't be reached. Check the connection and reload the page.</Problem> : <Waiting>Opening the sign-in...</Waiting>;
  if (!isSignedIn) return <SignIn routing="hash" appearance={{ variables: { colorPrimary: "#c8193c", borderRadius: "12px", fontFamily: "Atkinson Hyperlegible, sans-serif" } }} />;
  if (state === "asking") return <Waiting>Checking who you are...</Waiting>;
  return (
    <>
      {state === "owner" ? children : (
        <div className="stack">
          <h2>This attic belongs to someone else</h2>
          <p>You are signed in, but only the owner can bring a disk. If this is your attic, the setting <code>ATTIC_OWNER_ID</code> must be your id: <code>{userId}</code></p>
          <p><a href="/shelf">Try a program from the shelf</a></p>
        </div>
      )}
      <p><button type="button" className="quiet" onClick={leave}>Sign out</button></p>
    </>
  );
}
