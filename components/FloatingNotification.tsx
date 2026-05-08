import React, { useState, useEffect, useCallback, useRef, useContext } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, RefreshCcw, Package, X, Bell } from 'lucide-react';
import { orderApi } from '../api';
import { RefreshAlertsContext } from '../context/RefreshAlertsContext';

const STORAGE_KEY_COLLAPSED = 'floatingNotification_collapsed';
const STORAGE_KEY_POSITION = 'floatingNotification_position';

export const FloatingNotification: React.FC = () => {
    const [messages, setMessages] = useState<{ text: string; icon: React.ReactNode; color: string }[]>([]);
    const [totalCount, setTotalCount] = useState(0); // 待处理总条数：异常 + 退换货 + 调货
    const [index, setIndex] = useState(0);
    const [isCollapsed, setIsCollapsed] = useState(() => {
        const saved = localStorage.getItem(STORAGE_KEY_COLLAPSED);
        return saved === 'true';
    });
    const [position, setPosition] = useState(() => {
        const saved = localStorage.getItem(STORAGE_KEY_POSITION);
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch {
                return { bottom: 96, right: 24 };
            }
        }
        return { bottom: 96, right: 24 };
    });
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const containerRef = useRef<HTMLDivElement>(null);
    const location = useLocation();
    const { refreshTrigger } = useContext(RefreshAlertsContext);

    const fetchAlerts = useCallback(async () => {
        try {
            const data = await orderApi.getAlerts();
            const newMessages: { text: string; icon: React.ReactNode; color: string }[] = [];

            if (data.exception > 0) {
                newMessages.push({
                    text: `有 ${data.exception} 个异常订单待处理`,
                    icon: <AlertTriangle size={18} />,
                    color: 'bg-red-500'
                });
            }
            if (data.refund > 0) {
                newMessages.push({
                    text: `有 ${data.refund} 个退换货待处理`,
                    icon: <RefreshCcw size={18} />,
                    color: 'bg-pink-500'
                });
            }
            if (data.toOrder > 0) {
                newMessages.push({
                    text: `有 ${data.toOrder} 个调货订单待处理`,
                    icon: <Package size={18} />,
                    color: 'bg-amber-500'
                });
            }

            setMessages(newMessages);
            setTotalCount((data.exception || 0) + (data.refund || 0) + (data.toOrder || 0));
        } catch (err) {
            console.error('获取提醒失败', err);
        }
    }, []);

    useEffect(() => {
        fetchAlerts();
        const interval = setInterval(fetchAlerts, 45000);
        return () => clearInterval(interval);
    }, [fetchAlerts]);

    // 订单变更后由 App 触发 refreshTrigger，此处同步拉取最新提醒
    useEffect(() => {
        if (refreshTrigger > 0) fetchAlerts();
    }, [refreshTrigger, fetchAlerts]);

    useEffect(() => {
        if (location.pathname === '/orders' || location.pathname === '/delivery') {
            fetchAlerts();
        }
    }, [location.pathname, fetchAlerts]);

    useEffect(() => {
        if (messages.length > 0 && !isCollapsed) {
            const interval = setInterval(() => {
                setIndex(prev => (prev + 1) % messages.length);
            }, 4000);
            return () => clearInterval(interval);
        }
    }, [messages.length, isCollapsed]);

    // 保存展开/收起状态
    useEffect(() => {
        localStorage.setItem(STORAGE_KEY_COLLAPSED, String(isCollapsed));
    }, [isCollapsed]);

    // 保存位置
    useEffect(() => {
        localStorage.setItem(STORAGE_KEY_POSITION, JSON.stringify(position));
    }, [position]);

    // 拖拽处理
    const handleTouchStart = (e: React.TouchEvent) => {
        const touch = e.touches[0];
        setIsDragging(true);
        setDragStart({
            x: touch.clientX - (position.left || window.innerWidth - (position.right || 0)),
            y: touch.clientY - (position.top || window.innerHeight - (position.bottom || 0))
        });
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (!isDragging) return;
        e.preventDefault();
        
        const touch = e.touches[0];
        const container = containerRef.current;
        if (!container) return;

        const rect = container.getBoundingClientRect();
        const newX = touch.clientX - dragStart.x;
        const newY = touch.clientY - dragStart.y;

        // 计算新位置，确保不超出屏幕边界
        const maxX = window.innerWidth - rect.width;
        const maxY = window.innerHeight - rect.height;
        
        const clampedX = Math.max(0, Math.min(newX, maxX));
        const clampedY = Math.max(0, Math.min(newY, maxY));

        // 判断靠近哪个边
        const distanceToRight = window.innerWidth - (clampedX + rect.width);
        const distanceToBottom = window.innerHeight - (clampedY + rect.height);

        setPosition({
            right: distanceToRight,
            bottom: distanceToBottom
        });
    };

    const handleTouchEnd = () => {
        setIsDragging(false);
    };

    const handleMouseDown = (e: React.MouseEvent) => {
        setIsDragging(true);
        setDragStart({
            x: e.clientX - (position.left || window.innerWidth - (position.right || 0)),
            y: e.clientY - (position.top || window.innerHeight - (position.bottom || 0))
        });
    };

    const handleMouseMove = (e: MouseEvent) => {
        if (!isDragging) return;
        
        const container = containerRef.current;
        if (!container) return;

        const rect = container.getBoundingClientRect();
        const newX = e.clientX - dragStart.x;
        const newY = e.clientY - dragStart.y;

        const maxX = window.innerWidth - rect.width;
        const maxY = window.innerHeight - rect.height;
        
        const clampedX = Math.max(0, Math.min(newX, maxX));
        const clampedY = Math.max(0, Math.min(newY, maxY));

        const distanceToRight = window.innerWidth - (clampedX + rect.width);
        const distanceToBottom = window.innerHeight - (clampedY + rect.height);

        setPosition({
            right: distanceToRight,
            bottom: distanceToBottom
        });
    };

    const handleMouseUp = () => {
        setIsDragging(false);
    };

    useEffect(() => {
        if (isDragging) {
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
            return () => {
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
            };
        }
    }, [isDragging, dragStart]);

    const toggleCollapse = (e: React.MouseEvent | React.TouchEvent) => {
        e.stopPropagation();
        setIsCollapsed(!isCollapsed);
    };

    // 如果没有消息，不显示
    if (messages.length === 0) return null;

    const current = messages[index];

    return (
        <div
            ref={containerRef}
            className="md:hidden"
            style={{
                position: 'fixed',
                bottom: `${position.bottom}px`,
                right: `${position.right}px`,
                zIndex: 9999,
                display: 'flex',
                alignItems: 'center',
                background: 'white',
                borderRadius: '9999px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                padding: isCollapsed ? '12px' : '8px 16px',
                maxWidth: isCollapsed ? 'auto' : '220px',
                overflow: 'hidden',
                cursor: isDragging ? 'grabbing' : 'grab',
                touchAction: 'none',
                transition: isDragging ? 'none' : 'all 0.3s ease'
            }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onMouseDown={handleMouseDown}
        >
            {isCollapsed ? (
                // 收起状态：只显示铃铛图标
                <div
                    onClick={toggleCollapse}
                    className="relative"
                    style={{ cursor: 'pointer' }}
                >
                    <Bell size={24} className="text-indigo-600" />
                    {totalCount > 0 && (
                        <div className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 bg-red-500 rounded-full flex items-center justify-center">
                            <span className="text-white text-xs font-bold">
                                {totalCount > 99 ? '99+' : totalCount}
                            </span>
                        </div>
                    )}
                </div>
            ) : (
                // 展开状态：显示完整消息
                <>
                    <div className={`${current.color} p-2 rounded-full text-white mr-3 shadow-sm transition-colors duration-500`}>
                        {current.icon}
                    </div>
                    <div className="flex-1 overflow-hidden relative h-6 w-32">
                        <div key={index} className="text-sm font-medium text-gray-800 animate-slide-up absolute w-full truncate">
                            {current.text}
                        </div>
                    </div>
                    <button
                        onClick={toggleCollapse}
                        className="ml-2 p-1 hover:bg-gray-100 rounded-full transition-colors"
                        style={{ cursor: 'pointer' }}
                    >
                        <X size={16} className="text-gray-500" />
                    </button>
                </>
            )}
            <style>{`
                @keyframes slide-up {
                    0% { transform: translateY(100%); opacity: 0; }
                    10% { transform: translateY(0); opacity: 1; }
                    90% { transform: translateY(0); opacity: 1; }
                    100% { transform: translateY(-100%); opacity: 0; }
                }
                .animate-slide-up {
                    animation: slide-up 4s linear infinite;
                }
            `}</style>
        </div>
    );
};
