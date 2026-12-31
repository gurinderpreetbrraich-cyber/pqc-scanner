import {createRoot} from "react-dom/client";
import {useEffect,useState} from "react";
import {ClerkProvider, SignIn, UserButton, OrganizationSwitcher, useAuth, useClerk, PricingTable} from "@clerk/react";

function Billing({getToken,orgId,ready}) {
  const clerk=useClerk();
  const [attempt,refresh]=useState(0);
  const [state,setState]=useState(null);
  const [failed,setFailed]=useState(false);
  const check=()=>refresh(n=>n+1);
  useEffect(()=>{
    const ctrl=new AbortController();
    async function load(){
      setFailed(false);
      try {
        const token=await getToken({skipCache:true});
        if (!token || ctrl.signal.aborted) throw Error();
        const r=await fetch("/session",{signal:ctrl.signal,redirect:"error",cache:"no-store",
          headers:{Authorization:"Bearer "+token,"X-Workspace":orgId||""}});
        if(!r.ok) throw Error();
        const data=await r.json();
        if(!ctrl.signal.aborted) setState(data);
      } catch {if(!ctrl.signal.aborted) setFailed(true);}
    }
    load();
    window.addEventListener("focus",check);
    return ()=>{ctrl.abort();window.removeEventListener("focus",check);};
  },[attempt,getToken,orgId]);
  const returning=new URLSearchParams(location.search).get("billing")==="return";
  const manage=()=>orgId?clerk.openOrganizationProfile():clerk.openUserProfile();
  return <>
    <nav>{ready.organizations && <OrganizationSwitcher hidePersonal={false} afterCreateOrganizationUrl="/" afterSelectOrganizationUrl="/" afterSelectPersonalUrl="/"/>}<UserButton/></nav>
    <section aria-live="polite">
      {failed?<p role="alert">Session verification failed. Sign in again or refresh.</p>:!state?<p>Verifying session…</p>:<>
        <strong>Verified · {state.buyer==="user"?"Personal":"Organization"} · {state.plan}</strong>
        <p>{state.included?"AI planning is included in this test plan.":returning?"Access pending. Refresh before attempting another checkout.":"AI planning is not included."}</p>
        {!state.admin && <p>Only organization admins can test checkout.</p>}
      </>}
      <nav><button className="action" onClick={check}>Refresh plan</button>
      {!failed && state?.admin && ready[state.buyer] && <button className="action" onClick={manage}>Manage test subscription</button>}</nav>
    </section>
    {!failed && state?.admin && ready[state.buyer] && !state.included && !returning &&
      <PricingTable for={state.buyer} newSubscriptionRedirectUrl="/dashboard?billing=return"/>}
  </>;
}
function App({ready}){
  const {isLoaded,isSignedIn,sessionId,orgId,orgRole,getToken}=useAuth();
  if(!isLoaded) return <p>Loading development session…</p>;
  if(!isSignedIn) return <div className="signin"><SignIn routing="hash" withSignUp fallbackRedirectUrl="/"/></div>;
  return <Billing ready={ready} key={[sessionId,orgId,orgRole].join(":")} orgId={orgId} getToken={getToken}/>;
}
const root=createRoot(document.getElementById("root"));
fetch("/config").then(r=>r.json()).then(({key,ready})=>{
  if (!key.startsWith("pk_test_")) throw Error();
  root.render(<>
    {(!ready.user || !ready.organization) && <section>
      <strong>Clerk Development setup</strong>
      {!ready.organizations && <p>Enable Organizations with personal accounts allowed.</p>}
      {!ready.user && <p>Personal checkout needs an enabled user plan with a test price.</p>}
      {!ready.organization && <p>Team checkout needs an enabled organization plan with a test price.</p>}
      <small>After setup, wait 30 seconds and reload. Sign-in can be tested separately.</small>
    </section>}
    <ClerkProvider publishableKey={key} afterSignOutUrl="/"><App ready={ready}/></ClerkProvider></>);
}).catch(()=>root.render(<p>Missing development configuration.</p>));
