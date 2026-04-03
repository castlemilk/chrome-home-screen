import { useMemo } from 'react'
import { useSettings } from '../contexts/SettingsContext'

const Greeting = () => {
  const { settings } = useSettings()

  const greeting = useMemo(() => {
    const hour = new Date().getHours()

    let message = 'Welcome back'
    if (hour < 12) message = 'Good morning'
    else if (hour < 17) message = 'Good afternoon'
    else message = 'Good evening'

    if (settings.userName) {
      message += `, ${settings.userName}`
    }

    return `${message}!`
  }, [settings.userName])

  return (
    <div className="greeting" data-testid="greeting">
      {greeting}
    </div>
  )
}

export default Greeting
