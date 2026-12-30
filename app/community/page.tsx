'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiClient } from '@/lib/api-client';

export default function CommunityPage() {
  const [builds, setBuilds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    apiClient.getPublicBuilds().then(({data}) => { if (active) setBuilds(data); })
      .catch(() => { if (active) setError('Could not load the showcase. Reload to retry.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return <div className="min-h-screen bg-background">
    <header className="border-b border-border bg-card"><div className="container mx-auto flex flex-wrap items-center justify-between gap-4 px-4 py-6">
      <div><h1 className="text-3xl font-bold">Public showcase</h1><p className="mt-1 text-muted-foreground">Explore and reuse builds that their owners chose to share.</p></div>
      <Button asChild variant="outline"><Link href="/">Home</Link></Button>
    </div></header>
    <main className="container mx-auto p-4 py-8">
      {loading ? <p>Loading builds...</p> : error ? <p role="alert">{error}</p> :
      !builds.length ? <Card className="p-8 text-center"><p>No public builds yet.</p><Button asChild><Link href="/builder">Create one</Link></Button></Card> :
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{builds.map(build => <Link key={build._id} href={'/builds/'+build._id}>
        <Card className="h-full p-6 hover:border-primary transition-colors"><h2 className="text-xl font-semibold">{build.name}</h2>
        <p className="line-clamp-2 text-sm text-muted-foreground">{build.description || 'Custom build'}</p>
        <p className="text-lg font-bold text-primary">${build.totalCost.toFixed(2)} USD</p>
        <p className="text-xs text-muted-foreground">Open parts, compatibility and 3D view</p></Card></Link>)}</div>}
    </main>
  </div>;
}
