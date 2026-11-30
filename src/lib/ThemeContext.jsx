import { createContext, useContext, useState, useEffect } from 'react'

const ThemeContext = createContext()

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('ct-theme') || 'dark')
  // Easy viewing: larger type, stronger contrast, plainer labels.
  const [easy, setEasy] = useState(() => localStorage.getItem('hb-easy') === '1')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('ct-theme', theme)
  }, [theme])

  useEffect(() => {
    document.documentElement.setAttribute('data-easy', easy ? 'on' : 'off')
    localStorage.setItem('hb-easy', easy ? '1' : '0')
  }, [easy])

  const toggle = () => setTheme(t => t === 'dark' ? 'light' : 'dark')
  const toggleEasy = () => setEasy(e => !e)

  return (
    <ThemeContext.Provider value={{ theme, toggle, easy, toggleEasy }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
