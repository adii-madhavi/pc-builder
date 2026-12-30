'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore, useBuildStore } from '@/lib/store';
import { apiClient } from '@/lib/api-client';
import { PCBuilder3D } from '@/components/3d/PCBuilder3D';
import { catalog } from '@/lib/catalog';
import { Input } from '@/components/ui/input';

export default function BuilderPage() {
  const router = useRouter();
  const {user, isLoading} = useAuthStore();
  const { selectedComponents, setSelectedComponent } = useBuildStore();
  const [name, setName] = useState('My Custom Build');
  const [description, setDescription] = useState('');
  const [isPublic, setPublic] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [loadingBuild, setLoadingBuild] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isLoading) return;
    let active = true;
    const q = new URLSearchParams(window.location.search);
    const edit = q.get('edit'), template = q.get('template');
    if (q.has('new')) useBuildStore.getState().clearSelectedComponents();
    if (!edit && !template) { setLoadingBuild(false); return; }
    if (edit && !user) { router.replace('/auth/login'); return; }
    apiClient.getBuild(edit || template!).then(({data: build}) => {
      if (!active) return;
      if (edit && build.userId !== user?._id) throw new Error('Only the owner may edit this build.');
      const parts = Object.fromEntries(Object.entries(build.components).map(([type,value]) => [type, Array.isArray(value) ? value.map(part=>catalog[type]?.find(p=>p._id===part._id) || part) : catalog[type]?.find(p=>p._id===(value as any)._id) || value]));
      useBuildStore.setState({selectedComponents: parts});
      setName((edit ? build.name : 'Copy of ' + build.name).slice(0,120));
      setDescription(build.description || '');
      setPublic(edit ? !!build.isPublic : false);
      setEditId(edit);
    }).catch(() => { if (active) setError('Could not load this build. Start a new one instead.'); })
      .finally(() => { if (active) setLoadingBuild(false); });
    return () => { active = false; };
  }, [isLoading, user?._id, router]);

  const handleSave = async () => {
    if (!user) { router.push('/auth/login'); return; }
    if(saving) return;
    if (!name.trim()) { setError('Enter a build name.'); return; }
    setSaving(true); setError('');
    try {
      const payload = { name, description, isPublic, components: selectedComponents };
      const response = editId ? await apiClient.updateBuild(editId, payload) : await apiClient.createBuild(payload);
      useBuildStore.getState().clearSelectedComponents();
      router.push('/builds/' + response.data._id);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save this build. Please try again.');
    } finally { setSaving(false); }
  };

  if (loadingBuild) return <p className="p-8">Loading your build...</p>;
  return <PCBuilder3D selectedComponents={selectedComponents}
    onComponentSelect={setSelectedComponent} onSave={handleSave}
    saving={saving} error={error} saveLabel={!user ? 'Sign in to save' : editId ? 'Save changes' : 'Save build'}
    starterControl={<>{!editId && Object.keys(selectedComponents).length === 0 && <button className="rounded-xl border p-3 text-sm text-primary hover:bg-secondary" onClick={()=>{
      const select = (type:string,id:string) => catalog[type].find(p=>p._id===id)!;
      useBuildStore.setState({selectedComponents:{cpu:select('cpu','cpu_7600x'), motherboard:select('motherboard','mobo_2'), ram:[select('ram','ram_1'),select('ram','ram_1')],gpu:select('gpu','gpu_5060'),storage:[select('storage','ssd_nv3')], psu:select('psu','psu_focus750'), cooler:select('cooler','cooler_pa120'), case:select('case','case_1')}});
    }}>Load example build</button>}</>}
    saveControls={user ? <div className="space-y-3 rounded-xl border p-4">
      <label className="block space-y-1 text-sm"><span>Build name</span><Input value={name} maxLength={120} onChange={e=>setName(e.target.value)} /></label>
      <label className="block space-y-1 text-sm"><span>Description (optional)</span><textarea className="w-full rounded-md border bg-background p-2 text-sm" rows={3} maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isPublic} onChange={e=>setPublic(e.target.checked)} /> Make public in the showcase</label>
      <p className="text-xs text-muted-foreground">Private by default. Public builds are accessible to anyone with the link.</p>
    </div> : <p className="text-xs text-muted-foreground">Explore freely. Create an account to save your parts.</p>} />;
}
