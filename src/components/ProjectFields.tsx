'use client'

import { MODELS, Params } from '@/lib/params'

/** Topic, model and the seven parameters. Shared by project creation and the
 *  root editor, so the two can never drift apart. */
export default function ProjectFields({
  topic,
  onTopic,
  model,
  onModel,
  params,
  onParams,
  disabled = false,
  typing = false,
}: {
  topic: string
  onTopic: (v: string) => void
  model: string
  onModel: (v: string) => void
  params: Params
  onParams: (p: Params) => void
  disabled?: boolean
  typing?: boolean
}) {
  const set = <K extends keyof Params>(k: K, v: Params[K]) => onParams({ ...params, [k]: v })

  return (
    <div className="fields">
      <label className="field wide">
        <span className="label">Topic</span>
        <input
          className={`topic-input ${typing ? 'typing' : ''}`}
          value={topic}
          onChange={(e) => onTopic(e.target.value)}
          placeholder="e.g. early detection of hearing loss in children"
          disabled={disabled && !typing}
          readOnly={typing}
          required
        />
      </label>

      <label className="field">
        <span className="label">Model</span>
        <select value={model} onChange={(e) => onModel(e.target.value)} disabled={disabled}>
          {MODELS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <span className="hint">Runs every stage of the pipeline</span>
      </label>

      <label className="field">
        <span className="label">Localization</span>
        <input
          value={params.localization}
          onChange={(e) => set('localization', e.target.value)}
          placeholder="Target locale, blank for none"
          disabled={disabled}
        />
        <span className="hint">A product that exists elsewhere counts as an opportunity, not a competitor</span>
      </label>

      <label className="field">
        <span className="label">Paper languages</span>
        <input value={params.language} onChange={(e) => set('language', e.target.value)} disabled={disabled} />
        <span className="hint">Languages of the papers to search</span>
      </label>

      <label className="field">
        <span className="label">Minimum citations</span>
        <input
          type="number"
          min={0}
          value={params.citationCount}
          onChange={(e) => set('citationCount', Number(e.target.value))}
          disabled={disabled}
        />
        <span className="hint">Below this, evidence is flagged as weak</span>
      </label>

      <label className="field">
        <span className="spread">
          <span className="label">Ideas to find</span>
          <span className="chip amber">{params.initBranch}</span>
        </span>
        <input
          type="range"
          min={1}
          max={8}
          value={params.initBranch}
          onChange={(e) => set('initBranch', Number(e.target.value))}
          disabled={disabled}
        />
        <span className="hint">Distinct mechanisms the search returns</span>
      </label>

      <label className="field">
        <span className="spread">
          <span className="label">Products per idea</span>
          <span className="chip amber">{params.productBranch}</span>
        </span>
        <input
          type="range"
          min={1}
          max={5}
          value={params.productBranch}
          onChange={(e) => set('productBranch', Number(e.target.value))}
          disabled={disabled}
        />
        <span className="hint">Implementations mocked for each surviving idea</span>
      </label>

      <label className="field toggle">
        <input
          type="checkbox"
          checked={params.gapsAllowed}
          onChange={(e) => set('gapsAllowed', e.target.checked)}
          disabled={disabled}
        />
        <span>
          <span className="label">Allow research gaps</span>
          <span className="hint">Keep ideas whose evidence still has open gaps</span>
        </span>
      </label>

      <label className="field toggle">
        <input
          type="checkbox"
          checked={params.goodHardwareOnly}
          onChange={(e) => set('goodHardwareOnly', e.target.checked)}
          disabled={disabled}
        />
        <span>
          <span className="label">Consumer hardware only</span>
          <span className="hint">Products must run on what people already own</span>
        </span>
      </label>
    </div>
  )
}
