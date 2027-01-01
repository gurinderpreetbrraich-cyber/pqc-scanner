import {createRoot} from "react-dom/client";
import {useEffect,useState} from "react";
import {ClerkProvider, SignIn, UserButton, OrganizationSwitcher, useAuth, useClerk, PricingTable} from "@clerk/react";

import {Dashboard} from "./dashboard.jsx";

const dashboard=location.pathname==="/dashboard" && new URLSearchParams(location.search).get("billing")!=="return";
const destination=dashboard?"/dashboard":"/";
function Billing({getToken,orgId,ready}) {
  const clerk=useClerk();
  const [selected,select]=useState(null);
  const [attempt,refresh]=useState(0);
  const returning=new URLSearchParams(location.search).get("billing")==="return";
  const [result,setResult]=useState(null);
  const pending=result?.attempt!==attempt;
  const state=pending ? null : result?.data;
  const failed=!pending && result?.error;
  const check=()=>refresh(n=>n+1);
  useEffect(()=>{
    const ctrl=new AbortController();
    const timer=setTimeout(()=>{
      ctrl.abort();
      setResult({attempt,error:"Plan check timed out. Check your connection and try Refresh plan again."});
    },15000);
    async function load(){
      try {
        const token=await getToken({skipCache:true});
        if (ctrl.signal.aborted) return;
        if (!token) throw Error("session");
        const r=await fetch("/session",{signal:ctrl.signal,redirect:"error",cache:"no-store",
          headers:{Authorization:"Bearer "+token,"X-Workspace":orgId||""}});
        if(!r.ok) throw Error(r.status===401?"session":"server");
        const data=await r.json();
        if(!ctrl.signal.aborted) setResult({attempt,data,time:new Date().toLocaleTimeString()});
      } catch (err) {
        if(!ctrl.signal.aborted) setResult({attempt,error:err.message==="session"?
          "Session verification failed. Sign out and sign back in to this workspace.":
          "Could not reach the plan service. Try Refresh plan again."});
      } finally { clearTimeout(timer); }
    }
    load();
    window.addEventListener("focus",check);
    return ()=>{ctrl.abort();clearTimeout(timer);window.removeEventListener("focus",check);};
  },[attempt,getToken,orgId]);
  const retrying=returning && state && !state.included && attempt<3;
  useEffect(()=>{
    if(pending || !retrying) return;
    const retry=setTimeout(check,3000);
    return ()=>clearTimeout(retry);
  },[pending,retrying,attempt]);
  const manage=()=>orgId?clerk.openOrganizationProfile():clerk.openUserProfile();
  return <>
    <nav>{ready.organizations && <OrganizationSwitcher hidePersonal={false} afterCreateOrganizationUrl={destination} afterSelectOrganizationUrl={destination} afterSelectPersonalUrl={destination}/>}<UserButton/>
      {dashboard && <button className="action" disabled={pending} onClick={check}>Refresh workspace</button>}
    </nav>
    {dashboard ? failed ? <p role="alert">{failed}</p> : state ?
      <Dashboard session={state} getToken={getToken} orgId={orgId} selected={selected} select={select}/> :
      <p role="status">Verifying session…</p> : <>
    <section aria-live="polite">
      {failed?<p role="alert">{failed}</p>:!state?<p>Verifying session…</p>:<>
        <strong>Verified · {state.buyer==="user"?"Personal":"Organization"} · {state.plan}</strong>
        <dl className="access">
          <div><dt>Your role</dt><dd>{state.role}</dd></div>
          <div><dt>AI in this plan</dt><dd>{state.included ? "Included" : "Not included"}</dd></div>
          <div><dt>Generate AI plans</dt><dd>{state.canGenerate ? "Allowed" : state.included ? "Role restricted" : "Unavailable"}</dd></div>
          <div><dt>Manage billing</dt><dd>{state.admin ? "Allowed" : "Admin only"}</dd></div>
        </dl>
        {state.included && !state.canGenerate &&
          <p>Team includes AI planning. Only organization admins and analysts can generate plans.</p>}
        {!state.included && returning && <p>{retrying ? "Waiting for Clerk. Checking again shortly…" :
          "Access is still pending. Check the subscription before trying another purchase."}</p>}
        <small>This page checks permissions only. It does not generate plans or send data to OpenAI.</small>
      </>}
      <p role="status">{pending?"Checking the latest plan with Clerk…":state?
        "Last verified at "+result.time+" · Check "+(attempt+1):"Plan unavailable"}</p>
      <nav><button type="button" className="action" disabled={pending} onClick={check}>{pending?"Checking…":"Refresh plan"}</button>
      {!failed && state?.admin && ready[state.buyer] && <button className="action" onClick={manage}>Manage test subscription</button>}</nav>
    </section>
    {!failed && state?.admin && ready[state.buyer] && !state.included && !returning &&
      <PricingTable for={state.buyer} newSubscriptionRedirectUrl="/dashboard?billing=return"/>}
    </>}
  </>;
}
function App({ready}){
  const {isLoaded,isSignedIn,sessionId,orgId,orgRole,getToken}=useAuth();
  if(!isLoaded) return <p>Loading development session…</p>;
  if(!isSignedIn) return <div className="signin"><SignIn routing="hash" withSignUp fallbackRedirectUrl={destination}/></div>;
  return <Billing ready={ready} key={[sessionId,orgId,orgRole].join(":")} orgId={orgId} getToken={getToken}/>;
}
if (dashboard) {
  document.querySelector("h1").textContent="Private workspace";
  document.querySelector(".intro").textContent="Synthetic examples only. Reports are cleared within 24 hours or when staging restarts. No live scans or AI calls.";
  const link=document.querySelector("header a");
  link.href="/";
  link.textContent="Test checkout";
}
const root=createRoot(document.getElementById("root"));
fetch("/config").then(r=>r.json()).then(({key,ready})=>{
  if (!key.startsWith("pk_test_")) throw Error();
  root.render(<>
    {!dashboard && (!ready.user || !ready.organization) && <section>
      <strong>Clerk Development setup</strong>
      {!ready.organizations && <p>Enable Organizations with personal accounts allowed.</p>}
      {!ready.user && <p>Personal checkout needs an enabled user plan with a test price.</p>}
      {!ready.organization && <p>Team checkout needs an enabled organization plan with a test price.</p>}
      <small>After setup, wait 30 seconds and reload. Sign-in can be tested separately.</small>
    </section>}
    <ClerkProvider publishableKey={key} afterSignOutUrl={destination}><App ready={ready}/></ClerkProvider></>);
}).catch(()=>root.render(<p>Missing development configuration.</p>));
