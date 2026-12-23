import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { publicApi } from '@/api/client'
import { defaultSettings, GalleryContext } from '@/lib/gallery'
import { Header } from './Header'
import { Footer } from './Footer'

export function PublicLayout() {
  const [settings, setSettings] = useState(defaultSettings)

  useEffect(() => {
    // En cas d'échec, les coordonnées par défaut restent affichées.
    publicApi.getGallery().then(setSettings).catch(() => {})
  }, [])

  return (
    <GalleryContext.Provider value={settings}>
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1">
          <Outlet />
        </main>
        <Footer />
      </div>
    </GalleryContext.Provider>
  )
}
