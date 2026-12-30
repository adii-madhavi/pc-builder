'use client';

import {useEffect, useState} from 'react';
import {useParams, useRouter} from 'next/navigation';
import Link from 'next/link';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {AssemblyCanvas} from '@/components/3d/AssemblyCanvas';
import {CompatibilityDisplay} from '@/components/builder/CompatibilityDisplay';
import {CostCalculator} from '@/components/builder/CostCalculator';
import {apiClient} from '@/lib/api-client';
import {useAuthStore, type Build, type BuildComponent} from '@/lib/store';
import {componentTypes, summarizeBuild} from '@/lib/build-utils';

type SavedBuild = Build & {userId: string; isPublic: boolean};
export default function BuildPage() {
  const id = useParams().id as string;
  const router = useRouter();
  const {user, isLoading} = useAuthStore();
  const [build, setBuild] = useState<SavedBuild | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isLoading) return;
    let active = true;
    setLoading(true); setBuild(null); setError('');
    apiClient.getBuild(id).then(({data}) => { if (active) setBuild(data); })
      .catch(() => { if (active) setError('Build not found or unavailable. Sign in if it is private.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, isLoading, user?._id]);
  if (loading) return <p className="p-8">Loading build...</p>;
  if (!build) return <main className="p-8 space-y-4"><p role="alert">{error}</p><Button asChild><Link href="/">Home</Link></Button></main>;
  const owner = user?._id === build.userId;
  const summary = summarizeBuild(build.components);
  const parts = componentTypes.flatMap(type => {
    const value = build.components[type];
    return (Array.isArray(value) ? value : value ? [value] : []).map(part => ({type, part}));
  });
  function exportParts() {
    if (!build) return;
    const payload = { name: build.name, parts: parts.map(({type,part}) => ({ type, brand: part.brand, model: part.model, priceUSD: part.price })), totalUSD: summary.totalCost, estimatedWatts: summary.estimatedWatts, recommendedPSUWatts: summary.recommendedWatts, compatibility: summary.compatibility };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)], {type:'application/json'}));
    const anchor = document.createElement('a'); anchor.href=url; anchor.download='pc-build-parts.json'; anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    setNotice('Parts list downloaded.');
  }
  async function removeBuild() {
    setBusy(true); setError('');
    try { await apiClient.deleteBuild(id); router.push('/profile'); }
    catch { setError('Could not delete this build. Try again.'); setBusy(false); }
  }
  return <main className="min-h-screen bg-background">
    <header className="border-b bg-card"><div className="container mx-auto px-4 py-6 space-y-4">
      <nav className="flex flex-wrap gap-4 text-sm"><Link className="underline" href="/">Home</Link><Link className="underline" href="/community">Showcase</Link>{owner && <Link className="underline" href="/profile">My builds</Link>}</nav>
      <div className="flex flex-wrap gap-4 items-start justify-between"><div><p className="text-xs uppercase tracking-widest text-primary">{build.isPublic?'Public build':'Private build'}</p><h1 className="mt-2 text-3xl font-bold break-words">{build.name}</h1><p className="mt-1 text-muted-foreground break-words">{build.description}</p></div>
      <div><p className="text-xs text-muted-foreground">Catalog estimate (USD)</p><p className="text-3xl font-bold text-primary">${summary.totalCost.toFixed(2)}</p></div></div>
      <div className="flex flex-wrap gap-2">
        {owner && <Button asChild><Link href={'/builder?edit='+id}>Edit build</Link></Button>}
        <Button asChild variant="outline"><Link href={'/builder?template='+id}>Use as template</Link></Button>
        <Button variant="outline" onClick={exportParts}>Download parts list</Button>
        {build.isPublic && <Button variant="outline" onClick={async()=>{try {await navigator.clipboard.writeText(window.location.href);setNotice('Public link copied.')} catch {setNotice('Copy the public link from your address bar.')}}}>Copy public link</Button>}
        {owner && <Button variant="destructive" onClick={()=>setConfirmDelete(true)}>Delete build</Button>}
      </div>
      {owner && confirmDelete && <div className="flex flex-wrap items-center gap-2" role="alert"><p>Delete this saved build permanently?</p><Button variant="destructive" disabled={busy} onClick={removeBuild}>{busy?'Deleting...':'Confirm deletion'}</Button><Button variant="outline" disabled={busy} onClick={()=>setConfirmDelete(false)}>Cancel</Button></div>}
      <p role="status" className="text-sm text-primary">{notice}</p>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div></header>
    <div className="container mx-auto px-4 py-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="min-w-0 space-y-6"><Card className="p-0 overflow-hidden h-[420px] lg:h-[580px]"><AssemblyCanvas components={build.components}/></Card>
      <Card className="p-6"><h2 className="text-xl font-bold">Parts list</h2>
        <div className="divide-y">{parts.map(({type,part},i)=><div key={part._id+i} className="flex items-start justify-between gap-3 py-3"><div><p className="text-xs uppercase text-muted-foreground">{type}</p><p className="font-medium">{part.brand} {part.model}</p></div><span className="whitespace-nowrap text-primary">${part.price.toFixed(2)}</span></div>)}</div>
      </Card></section>
      <aside className="space-y-4"><CompatibilityDisplay compatibility={summary.compatibility}/><CostCalculator components={build.components}/>
      <Card className="p-5"><h2 className="font-bold">Power & relative scores</h2><dl className="grid grid-cols-2 gap-3 text-sm"><dt>Estimated draw</dt><dd>{summary.estimatedWatts} W</dd><dt>Recommended PSU</dt><dd>{summary.recommendedWatts} W</dd><dt>CPU score</dt><dd>{build.components.cpu?.performanceScore ?? 'Not selected'}</dd><dt>GPU score</dt><dd>{build.components.gpu?.performanceScore ?? 'Not selected'}</dd></dl>
      <p className="text-xs text-muted-foreground">Scores are relative catalog values, not benchmark results. Power uses catalog wattages and a 25% allowance; temperature and frame rates are not simulated.</p></Card></aside>
    </div>
  </main>;
}
