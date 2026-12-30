'use client';

import {useEffect,useState} from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {Box, ShieldCheck, Layers3, ArrowRight} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {useAuthStore} from '@/lib/store';
import {apiClient} from '@/lib/api-client';

export default function Home() {
  const {user}=useAuthStore();
  const [builds,setBuilds]=useState<any[]>([]);
  useEffect(()=>{let active=true; apiClient.getPublicBuilds().then(({data})=>{if(active)setBuilds(data);}).catch(()=>{});return()=>{active=false;};},[]);
  const features=[
    {icon:Box,title:'Inspect in 3D',description:'Orbit, explode and inspect selected parts with guided assembly and RGB previews.'},
    {icon:ShieldCheck,title:'Check before you buy',description:'Check sockets, memory, clearances and estimated PSU requirements using a shared rule engine.'},
    {icon:Layers3,title:'Build your shortlist',description:'Name, save, edit and export your parts list. Share only when you choose.'},
  ];
  return <main className="min-h-screen bg-gradient-to-b from-slate-950 via-background to-background">
    <header className="sticky top-0 z-20 border-b border-white/10 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <Link href="/" className="flex items-center gap-2 font-bold"><span className="grid h-9 w-9 rounded-xl bg-primary text-primary-foreground place-items-center"><Box size={20}/></span>PC Builder</Link>
        <nav className="flex flex-wrap items-center gap-3 text-sm"><Link href="/community" className="text-muted-foreground hover:text-foreground">Showcase</Link><Button asChild variant="outline" size="sm"><Link href={user?'/profile':'/auth/login'}>{user?'My builds':'Sign in'}</Link></Button></nav>
      </div>
    </header>
    <section className="mx-auto max-w-7xl grid items-center gap-8 px-5 py-12 md:py-20 lg:grid-cols-2">
      <div className="space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"><span className="h-2 w-2 rounded-full bg-primary"/> Interactive PC workspace</div>
        <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.07]">Plan your next PC.<br/><span className="text-primary">See how it fits.</span></h1>
        <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">Choose parts, inspect a visual assembly and check catalog compatibility before you decide. Try the builder immediately, no sign-in required.</p>
        <div className="flex flex-wrap gap-3"><Button asChild size="lg"><Link href="/builder">Start Building <ArrowRight size={17}/></Link></Button><Button asChild size="lg" variant="outline"><Link href="/community">Browse builds</Link></Button></div>
        <p className="text-xs text-muted-foreground">Illustrative 3D models • USD catalog snapshot • no measured FPS claims</p>
      </div>
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-card shadow-2xl shadow-emerald-900/15">
        <Image src="/pc-build-hero.png" alt="Illustrative PC assembly with illuminated computer components" width={1000} height={700} className="h-auto w-full object-cover"/>
      </div>
    </section>
    <section className="mx-auto grid max-w-7xl gap-4 px-5 pb-12 md:grid-cols-3">{features.map(({icon:Icon,title,description})=><Card key={title} className="bg-card/80 p-6"><span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary"><Icon size={23}/></span><h2 className="text-xl font-semibold">{title}</h2><p className="text-sm leading-relaxed text-muted-foreground">{description}</p></Card>)}</section>
    {builds.length>0 && <section className="mx-auto max-w-7xl px-5 pb-12 space-y-5">
      <div className="flex justify-between items-center"><h2 className="text-2xl font-bold">Public showcase</h2><Link href="/community" className="text-sm text-primary underline">View all</Link></div>
      <div className="grid gap-4 md:grid-cols-3">{builds.slice(0,6).map(b=><Link key={b._id} href={'/builds/'+b._id}><Card className="p-5 h-full hover:border-primary"><h3 className="font-semibold">{b.name}</h3><p className="text-xs text-muted-foreground line-clamp-2">{b.description}</p><p className="font-bold text-primary">${b.totalCost.toFixed(2)} USD</p></Card></Link>)}</div>
    </section>}
    <footer className="border-t border-border py-7 px-5 text-center text-xs text-muted-foreground">PC Build Simulator • Catalog estimates are not retailer quotes or manufacturer guarantees.</footer>
  </main>;
}
