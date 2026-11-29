import { Outlet } from 'react-router';
import { Disclaimer, LegalTabs } from './components/common';

/** Legal & Compliance frame: sub-navigation, the verification disclaimer, then the active page. */
export function LegalLayout() {
  return (
    <>
      <LegalTabs />
      <Disclaimer />
      <Outlet />
    </>
  );
}
