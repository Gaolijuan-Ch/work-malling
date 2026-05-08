import React, { createContext } from 'react';

export interface RefreshAlertsContextValue {
  refreshTrigger: number;
  refreshAlerts: () => void;
}

const defaultValue: RefreshAlertsContextValue = {
  refreshTrigger: 0,
  refreshAlerts: () => {},
};

export const RefreshAlertsContext = createContext<RefreshAlertsContextValue>(defaultValue);
