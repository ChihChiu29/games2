import React, { useCallback, useEffect, useRef } from 'react';
import { useLayoutEditor } from './LayoutProvider.jsx';

/**
 * Lightweight layout-tracked element.
 * Applies { x, y, scale, rotate } using CSS individual transform properties
 * (translate / rotate / scale) so inner CSS keyframe animations and existing
 * CSS `transform` centering rules remain completely untouched.
 */
export function LayoutItem({
  id,
  label,
  as: Tag = 'div',
  style,
  children,
  ...rest
}) {
  const ctx = useLayoutEditor();
  const elRef = useRef(null);

  const getElement = useCallback(() => elRef.current, []);

  const registerItem = ctx?.registerItem;

  useEffect(() => {
    if (!registerItem || !id) return undefined;
    return registerItem(id, label || id, getElement);
  }, [registerItem, id, label, getElement]);

  const t = ctx && id ? ctx.getItemTransform(id) : null;
  const hasOffset =
    t && (t.x !== 0 || t.y !== 0 || t.scale !== 1 || t.rotate !== 0);

  const mergedStyle = hasOffset
    ? {
        ...style,
        translate: `${t.x}px ${t.y}px`,
        scale: `${t.scale}`,
        rotate: `${t.rotate}deg`,
      }
    : style;

  return (
    <Tag
      ref={elRef}
      data-layout-id={id}
      style={mergedStyle}
      {...rest}
    >
      {children}
    </Tag>
  );
}
