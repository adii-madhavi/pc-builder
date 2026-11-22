'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';
import { describeSpecs } from '@/components/3d/assembly';
import { DeltaBadge, PriceHistoryChart, Sparkline } from './PriceHistory';

const SORTS = {
  featured: () => 0,
  'price-asc': (a: any, b: any) => a.price - b.price,
  'price-desc': (a: any, b: any) => b.price - a.price,
  performance: (a: any, b: any) => (b.performanceScore ?? 0) - (a.performanceScore ?? 0),
  'msrp-gap': (a: any, b: any) => (a.price / (a.msrp || a.price)) - (b.price / (b.msrp || b.price)),
} as const;

interface ComponentSelectorProps {
  type: string;
  /** A single part, or an array of parts when `maxCount` allows several. */
  selected?: any;
  onSelect: (component: any) => void;
  /** When set (>1), clicking a part adds another copy instead of replacing it. */
  maxCount?: number;
}

const componentTypes = {
  cpu: 'CPU',
  gpu: 'GPU',
  motherboard: 'Motherboard',
  ram: 'RAM',
  psu: 'PSU',
  storage: 'Storage',
  cooler: 'Cooler',
  case: 'Case',
};

const componentImages: Record<string, string> = {
  cpu: '/components/cpu-3d.png',
  gpu: '/components/gpu-3d.png',
  motherboard: '/components/motherboard-3d.png',
  ram: '/components/ram-3d.png',
  psu: '/components/psu-3d.png',
  storage: '/components/storage-3d.png',
  cooler: '/components/cooler-3d.png',
  case: '/components/case-3d.png',
};

function getComponentImage(type: string): string {
  return componentImages[type.toLowerCase()] || '/components/cpu-3d.png';
}

export function ComponentSelector({ type, selected, onSelect, maxCount }: ComponentSelectorProps) {
  const multiple = !!maxCount && maxCount > 1;
  const selectedList: any[] = Array.isArray(selected) ? selected : selected ? [selected] : [];
  const countOf = (id: string) => selectedList.filter(part => part._id === id).length;
  const isSelected = (id: string) => countOf(id) > 0;
  const full = multiple && selectedList.length >= maxCount!;
  const choose = (component: any) => {
    if (!multiple) return onSelect(component);
    if (full) return;
    onSelect([...selectedList, component]);
  };
  const removeOne = (id: string) => {
    const index = selectedList.map(part => part._id).lastIndexOf(id);
    if (index < 0) return;
    const next = selectedList.filter((_, i) => i !== index);
    onSelect(next.length ? next : null);
  };
  const grouped = Array.from(new Map(selectedList.map(part => [part._id, part])).values());
  const [components, setComponents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [priceRange, setPriceRange] = useState({ min: 0, max: 10000 });
  const [sort, setSort] = useState<keyof typeof SORTS>('featured');
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadComponents = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.getComponentsByType(type, 100);
      if (active) setComponents(response.data.components || []);
    } catch (error) {
      if (active) setError('Could not load components. Please reload to try again.');
    } finally {
      if (active) setLoading(false);
    }
    };
    loadComponents();
    return () => { active = false; };
  }, [type]);

  const filtered = components.filter((c) =>
    `${c.brand} ${c.model}`.toLowerCase().includes(searchTerm.trim().toLowerCase()) &&
    c.price >= priceRange.min && c.price <= priceRange.max
  ).sort(SORTS[sort]);

  const handleSearch = (value: string) => {
    setSearchTerm(value);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label className="text-sm font-medium text-foreground">Search</label>
        <Input
          aria-label="Search components"
          placeholder="Search by brand or model..."
          value={searchTerm}
          onChange={(e) => handleSearch(e.target.value)}
          className="bg-secondary text-foreground border border-border"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium text-foreground">Price Range</label>
        <div className="flex gap-2">
          <Input
            type="number"
            aria-label="Minimum price"
            min="0"
            placeholder="Min"
            value={priceRange.min}
            onChange={(e) => setPriceRange({ ...priceRange, min: parseInt(e.target.value) || 0 })}
            className="bg-secondary text-foreground border border-border"
          />
          <Input
            type="number"
            aria-label="Maximum price"
            min="0"
            placeholder="Max"
            value={priceRange.max}
            onChange={(e) => setPriceRange({ ...priceRange, max: e.target.value === '' ? 10000 : Number(e.target.value) })}
            className="bg-secondary text-foreground border border-border"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <label htmlFor={`sort-${type}`} className="text-sm font-medium text-foreground">Sort</label>
        <select id={`sort-${type}`} value={sort} onChange={e => setSort(e.target.value as keyof typeof SORTS)}
          className="h-8 rounded-md border border-border bg-secondary px-2 text-xs text-foreground">
          <option value="featured">Featured</option>
          <option value="price-asc">Price: low to high</option>
          <option value="price-desc">Price: high to low</option>
          <option value="performance">Performance</option>
          <option value="msrp-gap">Best deal vs MSRP</option>
        </select>
      </div>

      {multiple && (
        <div className="space-y-2 rounded-md border border-border p-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Selected {selectedList.length}/{maxCount}</span>
            {full && <span className="text-muted-foreground">All slots used</span>}
          </div>
          {grouped.length === 0 ? (
            <p className="text-xs text-muted-foreground">Click a part below to add it. You can add the same part more than once.</p>
          ) : grouped.map(part => (
            <div key={part._id} className="flex items-center justify-between gap-2 text-xs">
              <span className="min-w-0 truncate">{part.brand} {part.model}</span>
              <div className="flex shrink-0 items-center gap-1">
                <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" aria-label={`Remove one ${part.model}`} onClick={() => removeOne(part._id)}>−</Button>
                <span className="w-5 text-center tabular-nums">{countOf(part._id)}</span>
                <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" aria-label={`Add another ${part.model}`} disabled={full} onClick={() => choose(part)}>+</Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2 max-h-96 overflow-y-auto">
        {error ? <p role="alert" className="text-destructive">{error}</p> : loading ? (
          <p className="text-muted-foreground text-center py-4">Loading components...</p>
        ) : filtered.length === 0 ? (
          <p className="text-muted-foreground text-center py-4">No components found</p>
        ) : (
          filtered.map((component) => (
            <Card
              key={component._id}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected(component._id)}
              aria-disabled={full && !isSelected(component._id) ? true : undefined}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(component); } }}
              className={`p-3 border cursor-pointer transition-colors flex flex-col gap-2 ${
                isSelected(component._id)
                  ? 'border-primary bg-primary/10'
                  : full ? 'border-border opacity-60' : 'border-border hover:border-primary'
              }`}
              onClick={() => choose(component)}
            >
              <div className="relative w-14 h-14 flex-shrink-0">
                <Image
                  src={getComponentImage(component.type.toLowerCase())}
                  alt={`${component.brand} ${component.model}`}
                  fill
                  className="object-cover rounded"
                />
              </div>
              <div className="flex justify-between items-start flex-1">
                <div className="flex-1">
                  <h4 className="font-semibold text-foreground">{component.brand} {component.model}</h4>
                  <p className="text-xs text-muted-foreground mt-1">{describeSpecs(component).join(' · ')}</p>
                </div>
                <div className="text-right ml-3 shrink-0">
                  <p className="font-bold text-primary tabular-nums">${component.price.toLocaleString('en-US')}</p>
                  {component.msrp && component.msrp !== component.price && <p className="text-[10px] text-muted-foreground line-through tabular-nums">MSRP ${component.msrp}</p>}
                  {multiple && countOf(component._id) > 0 && <p className="text-xs text-muted-foreground">× {countOf(component._id)}</p>}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkline points={component.priceHistory} />
                  <DeltaBadge part={component} />
                </div>
                <button type="button" className="text-[11px] text-primary underline-offset-2 hover:underline"
                  aria-expanded={historyFor === component._id}
                  onClick={e => { e.stopPropagation(); setHistoryFor(historyFor === component._id ? null : component._id); }}
                  onKeyDown={e => e.stopPropagation()}>
                  {historyFor === component._id ? 'Hide history' : 'Price history'}
                </button>
              </div>
              {historyFor === component._id && (
                <div onClick={e => e.stopPropagation()} className="cursor-default">
                  <PriceHistoryChart part={component} height={130} />
                </div>
              )}
            </Card>
          ))
        )}
      </div>

      {selectedList.length > 0 && (
        <Button
          variant="outline"
          onClick={() => onSelect(null)}
          className="w-full"
        >
          {multiple ? 'Clear All' : 'Clear Selection'}
        </Button>
      )}
    </div>
  );
}
