'use client';

import { lteEnabled } from '@/lib/lteRecharge.mjs';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import styles from './Navbar.module.css';

export default function Navbar() {
  const { language, toggleLanguage, t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [careersOpen, setCareersOpen] = useState(false);
  const pathname = usePathname();
  const [theme, setTheme] = useState('light');
  const [scrolled, setScrolled] = useState(false);

  // Close drawer on path change
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  // Read theme on mount
  useEffect(() => {
    const activeTheme = document.documentElement.getAttribute('data-theme') || 'light';
    setTheme(activeTheme);
  }, []);

  // Listen to scroll to toggle class
  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 40) {
        setScrolled(true);
      } else {
        setScrolled(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
  };

  const toggleDrawer = () => setIsOpen(!isOpen);

  return (
    <>
      <header className={`${styles.navbarWrapper} ${scrolled ? styles.scrolled : ''}`}>
        <div className={`container ${styles.navbarContainer}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <Link href="/" className={styles.logo}>
              <img src="/logo.png" alt="Ratel Plus Logo" className={styles.logoImage} />
            </Link>
          </div>

          {/* Desktop Navigation */}
          <nav>
            <ul className={styles.navMenu}>
              <li>
                <Link href="/" className={`${styles.navLink} ${pathname === '/' ? styles.navItemActive : ''}`}>
                  {t('Home')}
                </Link>
              </li>
              <li className={styles.navItem}>
                <span className={styles.navLink} style={{ cursor: 'pointer' }}>
                  {t('Our Services')} <i className="bi bi-chevron-down"></i>
                </span>
                <div className={styles.dropdownMenu}>
                  <Link href="/services/voice" className={styles.dropdownItem}>
                    <i className="bi bi-telephone-outbound-fill" style={{ marginRight: '8px', color: 'var(--primary)' }}></i>
                    {t('VOIP (Ratel Phone App)')}
                  </Link>
                  <Link href="/reg-options/fiber" className={styles.dropdownItem}>
                    <i className="bi bi-hdd-network-fill" style={{ marginRight: '8px', color: 'var(--accent-green)' }}></i>
                    {t('Fiber To The Home (FTTH)')}
                  </Link>
                  <Link href="/reg-options" className={styles.dropdownItem}>
                    <i className="bi bi-sim-fill" style={{ marginRight: '8px', color: 'var(--primary)' }}></i>
                    {t('4G LTE Mobile Sim')}
                  </Link>
                </div>
              </li>

              <li className={styles.navItem}>
                <span className={styles.navLink} style={{ cursor: 'pointer' }}>
                  {t('About')} <i className="bi bi-chevron-down"></i>
                </span>
                <div className={styles.dropdownMenu}>
                  <Link href="/aboutus" className={styles.dropdownItem}>
                    <i className="bi bi-info-circle-fill" style={{ marginRight: '8px', color: 'var(--primary)' }}></i>
                    {t('About us')}
                  </Link>
                  <Link href="/about/ceo" className={styles.dropdownItem}>
                    <i className="bi bi-chat-quote-fill" style={{ marginRight: '8px', color: 'var(--accent-green)' }}></i>
                    {t('Message from CEO')}
                  </Link>
                  <Link href="/about/board" className={styles.dropdownItem}>
                    <i className="bi bi-people-fill" style={{ marginRight: '8px', color: 'var(--primary)' }}></i>
                    {t('Board Structure')}
                  </Link>
                  <Link href="/#team" className={styles.dropdownItem}>
                    <i className="bi bi-person-workspace" style={{ marginRight: '8px', color: 'var(--accent-green)' }}></i>
                    {t('Management Team')}
                  </Link>
                </div>
              </li>
              <li className={styles.navItem}>
                <span className={styles.navLink} style={{ cursor: 'pointer' }}>
                  {t('Careers')} <i className="bi bi-chevron-down"></i>
                </span>
                <div className={styles.dropdownMenu}>
                  <Link href="/careers" className={styles.dropdownItem}>
                    <i className="bi bi-briefcase-fill" style={{ marginRight: '8px', color: 'var(--primary)' }}></i>
                    {t('Job Openings')}
                  </Link>
                  <Link href="/academy" className={styles.dropdownItem}>
                    <i className="bi bi-mortarboard-fill" style={{ marginRight: '8px', color: 'var(--accent-green)' }}></i>
                    {t('Academy')}
                  </Link>
                </div>
              </li>
              <li>
                <Link href="/media" className={`${styles.navLink} ${pathname === '/media' || pathname?.startsWith('/media/') ? styles.navItemActive : ''}`}>
                  {t('News & Media')}
                </Link>
              </li>
              <li>
                <Link href="/#contact" className={styles.navLink}>
                  {t('Contact')}
                </Link>
              </li>
            </ul>
          </nav>
 
          <div className={styles.ctas}>
            <button 
              onClick={toggleLanguage} 
              className={styles.themeToggle}
              aria-label="Toggle Language" 
              title="Toggle English / Hausa"
              style={{ marginRight: '4px', gap: '4px', display: 'inline-flex', alignItems: 'center', fontSize: '12px', fontWeight: '700', borderRadius: '20px', width: 'auto', padding: '0 12px' }}
            >
              <i className="bi bi-globe" style={{ fontSize: '14px' }}></i>
              <span>{language === 'en' ? 'EN' : 'HA'}</span>
            </button>
            <button className={styles.themeToggle} onClick={toggleTheme} aria-label="Toggle Theme" title="Toggle Light/Dark Theme">
              <i className={`bi ${theme === 'light' ? 'bi-moon-stars-fill' : 'bi-sun-fill'}`} style={{ transition: 'transform 0.5s ease' }}></i>
            </button>
            <Link href="/airtime" className={styles.btnAirtime}>
              {t(lteEnabled ? 'Buy Airtime & Data' : 'Buy Airtime')}
            </Link>
            <Link href="/reg-options" className={styles.btnRegister}>
              {t('Register Now')}
            </Link>
          </div>

          {/* Right Header actions for Mobile */}
          <div className={styles.mobileHeaderActions}>
            <button 
              onClick={toggleLanguage} 
              className={styles.themeToggleMobile}
              aria-label="Toggle Language" 
              title="Toggle English / Hausa"
              style={{ marginRight: '4px', gap: '4px', display: 'inline-flex', alignItems: 'center', fontSize: '11px', fontWeight: '700', borderRadius: '20px', width: 'auto', padding: '0 10px' }}
            >
              <i className="bi bi-globe" style={{ fontSize: '13px' }}></i>
              <span>{language === 'en' ? 'EN' : 'HA'}</span>
            </button>
            <button className={styles.themeToggleMobile} onClick={toggleTheme} aria-label="Toggle Theme">
              <i className={`bi ${theme === 'light' ? 'bi-moon-stars-fill' : 'bi-sun-fill'}`}></i>
            </button>
            {/* Mobile Menu Toggle Button */}
            <button className={styles.mobileToggle} onClick={toggleDrawer} aria-label="Toggle Navigation Menu">
              <i className={`bi ${isOpen ? 'bi-x' : 'bi-list'}`}></i>
            </button>
          </div>
        </div>
      </header>

      {/* Drawer Overlay for Mobile */}
      <div 
        className={`${styles.drawerOverlay} ${isOpen ? styles.drawerOverlayActive : ''}`} 
        onClick={toggleDrawer}
      />

      {/* Mobile Drawer */}
      <div className={`${styles.mobileDrawer} ${isOpen ? styles.mobileDrawerOpen : ''}`}>
        <ul className={styles.mobileNavList}>
          <li>
            <Link href="/" className={styles.mobileNavLink}>
              {t('Home')}
            </Link>
          </li>
          <li>
            <div 
              className={styles.mobileNavLink} 
              onClick={() => setServicesOpen(!servicesOpen)}
              style={{ cursor: 'pointer' }}
            >
              <span>{t('Our Services')}</span>
              <i className={`bi ${servicesOpen ? 'bi-chevron-up' : 'bi-chevron-down'}`} style={{ fontSize: '14px' }}></i>
            </div>
            {servicesOpen && (
              <div className={styles.mobileSubmenu}>
                <Link href="/services/voice" className={styles.mobileSubLink}>{t('VOIP (Ratel Phone App)')}</Link>
                <Link href="/reg-options/fiber" className={styles.mobileSubLink}>{t('Fiber To The Home (FTTH)')}</Link>
                <Link href="/reg-options" className={styles.mobileSubLink}>{t('4G LTE Mobile Sim')}</Link>
              </div>
            )}
          </li>

          <li>
            <div 
              className={styles.mobileNavLink} 
              onClick={() => setAboutOpen(!aboutOpen)}
              style={{ cursor: 'pointer' }}
            >
              <span>{t('About')}</span>
              <i className={`bi ${aboutOpen ? 'bi-chevron-up' : 'bi-chevron-down'}`} style={{ fontSize: '14px' }}></i>
            </div>
            {aboutOpen && (
              <div className={styles.mobileSubmenu}>
                <Link href="/aboutus" className={styles.mobileSubLink}>{t('About us')}</Link>
                <Link href="/about/ceo" className={styles.mobileSubLink}>{t('Message from CEO')}</Link>
                <Link href="/about/board" className={styles.mobileSubLink}>{t('Board Structure')}</Link>
                <Link href="/#team" className={styles.mobileSubLink}>{t('Management Team')}</Link>
              </div>
            )}
          </li>
          <li>
            <div 
              className={styles.mobileNavLink} 
              onClick={() => setCareersOpen(!careersOpen)}
              style={{ cursor: 'pointer' }}
            >
              <span>{t('Careers')}</span>
              <i className={`bi ${careersOpen ? 'bi-chevron-up' : 'bi-chevron-down'}`} style={{ fontSize: '14px' }}></i>
            </div>
            {careersOpen && (
              <div className={styles.mobileSubmenu}>
                <Link href="/careers" className={styles.mobileSubLink}>{t('Job Openings')}</Link>
                <Link href="/academy" className={styles.mobileSubLink}>{t('Academy')}</Link>
              </div>
            )}
          </li>
          <li>
            <Link href="/media" className={styles.mobileNavLink}>
              {t('News & Media')}
            </Link>
          </li>
          <li>
            <Link href="/#contact" className={styles.mobileNavLink}>
              {t('Contact')}
            </Link>
          </li>
        </ul>

        <div className={styles.mobileDrawerCtas}>
          <button className={styles.themeToggleDrawer} onClick={toggleLanguage} aria-label="Toggle Language" style={{ marginBottom: '12px' }}>
            <i className="bi bi-globe"></i>
            <span>{language === 'en' ? 'Hausa (Hausa)' : 'English (Turanci)'}</span>
          </button>
          <button className={styles.themeToggleDrawer} onClick={toggleTheme} aria-label="Toggle Theme">
            <i className={`bi ${theme === 'light' ? 'bi-moon-stars-fill' : 'bi-sun-fill'}`}></i>
            <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
          </button>
          <Link href="/airtime" className={styles.btnAirtime}>
            {t(lteEnabled ? 'Buy Airtime & Data' : 'Buy Airtime')}
          </Link>
          <Link href="/reg-options" className={styles.btnRegister}>
            {t('Register Now')}
          </Link>
        </div>
      </div>
    </>
  );
}
