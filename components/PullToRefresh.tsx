import React, { useRef, useState, useCallback, useEffect } from 'react';

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  /** 外层可滚动容器，用于保存/恢复列表滚动位置 */
  scrollContainerRef?: React.MutableRefObject<HTMLDivElement | null>;
}

const PULL_THRESHOLD = 56;
const RESISTANCE = 0.5;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  children,
  className = '',
  disabled = false,
  scrollContainerRef,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const touchStartY = useRef(0);
  const pullDistanceRef = useRef(0);
  const pullingRef = useRef(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onMove = (e: TouchEvent) => {
      if (pullingRef.current && e.cancelable) e.preventDefault();
    };
    el.addEventListener('touchmove', onMove, { passive: false });
    return () => el.removeEventListener('touchmove', onMove);
  }, []);

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (disabled || refreshing) return;
      touchStartY.current = e.touches[0].clientY;
      pullDistanceRef.current = 0;
      pullingRef.current = false;
    },
    [disabled, refreshing]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (disabled || refreshing) return;
      const el = scrollRef.current;
      if (!el) return;
      const scrollTop = el.scrollTop;
      const y = e.touches[0].clientY;
      const delta = y - touchStartY.current;
      if (scrollTop <= 0 && delta > 0) {
        const dist = Math.min(delta * RESISTANCE, PULL_THRESHOLD * 1.5);
        pullDistanceRef.current = dist;
        pullingRef.current = dist > 2;
        setPullDistance(dist);
      }
    },
    [disabled, refreshing]
  );

  const handleTouchEnd = useCallback(() => {
    pullingRef.current = false;
    if (disabled || refreshing) {
      setPullDistance(0);
      pullDistanceRef.current = 0;
      return;
    }
    const currentPull = pullDistanceRef.current;
    setPullDistance(0);
    pullDistanceRef.current = 0;
    if (currentPull >= PULL_THRESHOLD) {
      setRefreshing(true);
      onRefresh()
        .then(() => {})
        .catch(() => {})
        .finally(() => setRefreshing(false));
    }
  }, [disabled, refreshing, onRefresh]);

  const setScrollEl = useCallback(
    (el: HTMLDivElement | null) => {
      (scrollRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
      if (scrollContainerRef) scrollContainerRef.current = el;
    },
    [scrollContainerRef]
  );

  return (
    <div
      ref={setScrollEl}
      className={className}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <div
        style={{
          transform: `translateY(${refreshing ? 48 : pullDistance}px)`,
          transition: refreshing ? 'transform 0.2s' : 'none',
        }}
      >
        {(refreshing || pullDistance > 0) && (
          <div
            className="flex justify-center items-center h-12 text-sm text-gray-400 shrink-0"
            aria-hidden
          >
            {refreshing ? (
              <span className="inline-flex items-center gap-2">
                <span className="inline-block w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                刷新中...
              </span>
            ) : (
              <span>{pullDistance >= PULL_THRESHOLD ? '释放刷新' : '下拉刷新'}</span>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
};
