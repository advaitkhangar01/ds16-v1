// client/src/components/projects/feasibility/BidirectionalPlotAreaInput.jsx
// Centralized, synchronized bidirectional Sq. Mtr. <-> Sq. Ft. Plot Area input component.
// Single authoritative internal state prevents infinite update loops and precision drift.

import React, { useState, useEffect } from 'react';
import {
  sqmToSqft,
  sqftToSqm,
  formatConverterArea,
  parseStrictAreaInput
} from '../../../utils/feasibilityCalculations';

export default function BidirectionalPlotAreaInput({
  initialSqm = null,
  initialSqft = null,
  allowZero = false,
  allowEmpty = false,
  required = true,
  disabled = false,
  onChange,
  sqmLabel = 'Plot Area (Sq. Mtr.)',
  sqftLabel = 'Plot Area (Sq. Ft.)',
  inputClassName = ''
}) {
  const [sqmText, setSqmText] = useState('');
  const [sqftText, setSqftText] = useState('');
  const [error, setError] = useState(null);

  // Hydrate from authoritative initial values when modal/form opens or prop changes
  useEffect(() => {
    const parsedSqm = initialSqm !== null && initialSqm !== undefined && initialSqm !== ''
      ? Number(initialSqm)
      : null;
    const parsedSqft = initialSqft !== null && initialSqft !== undefined && initialSqft !== ''
      ? Number(initialSqft)
      : null;

    let baseSqm = null;
    if (parsedSqm !== null && Number.isFinite(parsedSqm) && (allowZero ? parsedSqm >= 0 : parsedSqm > 0)) {
      baseSqm = parsedSqm;
    } else if (parsedSqft !== null && Number.isFinite(parsedSqft) && (allowZero ? parsedSqft >= 0 : parsedSqft > 0)) {
      baseSqm = sqftToSqm(parsedSqft);
    }

    if (baseSqm !== null) {
      const nextSqmText = formatConverterArea(baseSqm, 4);
      const nextSqftText = parsedSqft !== null && parsedSqm === null
        ? formatConverterArea(parsedSqft, 2)
        : formatConverterArea(sqmToSqft(baseSqm), 2);
      setSqmText(nextSqmText);
      setSqftText(nextSqftText);
      setError(null);
      if (typeof onChange === 'function') {
        onChange({ canonicalSqm: baseSqm, sqft: sqmToSqft(baseSqm), valid: true, isEmpty: false, error: null });
      }
    } else {
      setSqmText('');
      setSqftText('');
      setError(null);
      if (typeof onChange === 'function') {
        onChange({
          canonicalSqm: null,
          sqft: null,
          valid: allowEmpty,
          isEmpty: true,
          error: allowEmpty ? null : 'Plot Area is required.'
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSqm, initialSqft]);

  const handleSqmChange = (e) => {
    const raw = e.target.value;
    setSqmText(raw);

    if (raw.trim() === '') {
      setSqftText('');
      const check = parseStrictAreaInput('', { allowZero, allowEmpty });
      setError(check.valid ? null : check.error);
      if (typeof onChange === 'function') {
        onChange({ canonicalSqm: null, sqft: null, valid: check.valid, isEmpty: true, error: check.error });
      }
      return;
    }

    const check = parseStrictAreaInput(raw, { allowZero, allowEmpty });
    if (!check.valid) {
      setError(check.error);
      if (typeof onChange === 'function') {
        onChange({ canonicalSqm: null, sqft: null, valid: false, isEmpty: false, error: check.error });
      }
      return;
    }

    const exactSqm = check.value;
    const exactSqft = sqmToSqft(exactSqm);
    setSqftText(formatConverterArea(exactSqft, 2));
    setError(null);
    if (typeof onChange === 'function') {
      onChange({ canonicalSqm: exactSqm, sqft: exactSqft, valid: true, isEmpty: false, error: null });
    }
  };

  const handleSqftChange = (e) => {
    const raw = e.target.value;
    setSqftText(raw);

    if (raw.trim() === '') {
      setSqmText('');
      const check = parseStrictAreaInput('', { allowZero, allowEmpty });
      setError(check.valid ? null : check.error);
      if (typeof onChange === 'function') {
        onChange({ canonicalSqm: null, sqft: null, valid: check.valid, isEmpty: true, error: check.error });
      }
      return;
    }

    const check = parseStrictAreaInput(raw, { allowZero, allowEmpty });
    if (!check.valid) {
      setError(check.error);
      if (typeof onChange === 'function') {
        onChange({ canonicalSqm: null, sqft: null, valid: false, isEmpty: false, error: check.error });
      }
      return;
    }

    const exactSqft = check.value;
    const exactSqm = sqftToSqm(exactSqft);
    setSqmText(formatConverterArea(exactSqm, 4));
    setError(null);
    if (typeof onChange === 'function') {
      onChange({ canonicalSqm: exactSqm, sqft: exactSqft, valid: true, isEmpty: false, error: null });
    }
  };

  const baseInputCls = inputClassName ||
    'w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-mono focus:ring-1 focus:ring-blue-500 focus:outline-none disabled:bg-slate-100';

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {sqmLabel}{required ? ' *' : ''}
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={sqmText}
            onChange={handleSqmChange}
            disabled={disabled}
            placeholder="e.g. 929.0304"
            aria-label={sqmLabel}
            className={`${baseInputCls} ${error ? 'border-rose-400 bg-rose-50/40' : ''}`}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {sqftLabel}{required ? ' *' : ''}
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={sqftText}
            onChange={handleSqftChange}
            disabled={disabled}
            placeholder="e.g. 10000"
            aria-label={sqftLabel}
            className={`${baseInputCls} ${error ? 'border-rose-400 bg-rose-50/40' : ''}`}
          />
        </div>
      </div>
      {error && (
        <p className="text-[11px] font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
