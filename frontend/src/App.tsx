import { Navigate, Routes, Route } from 'react-router-dom'

import { NotFound } from '@/components/public/ui'
import { ScrollToTop } from '@/components/ScrollToTop'

// Layouts
import { PublicLayout } from '@/components/layout/PublicLayout'
import { AdminLayout } from '@/components/layout/AdminLayout'

// Public Pages
import { Home } from '@/pages/public/Home'
import { Gallery } from '@/pages/public/Gallery'
import { Artists } from '@/pages/public/Artists'
import { ArtistDetail } from '@/pages/public/ArtistDetail'
import { ArtworkDetail } from '@/pages/public/ArtworkDetail'
import { Editions } from '@/pages/public/Editions'
import { Events } from '@/pages/public/Events'
import { EventDetail } from '@/pages/public/EventDetail'
import { News } from '@/pages/public/News'
import { NewsDetail } from '@/pages/public/NewsDetail'
import { Contact } from '@/pages/public/Contact'
import { Labomaton } from '@/pages/public/Labomaton'
import { LabStudio } from '@/pages/public/LabStudio'
import { LabGuide } from '@/pages/public/LabGuide'
import { LabCart } from '@/pages/public/LabCart'
import { LabOrderPage } from '@/pages/public/LabOrder'

// Admin Pages
import { Login } from '@/pages/admin/Login'
import { Dashboard } from '@/pages/admin/Dashboard'
import { AdminArtists } from '@/pages/admin/Artists'
import { AdminArtworks } from '@/pages/admin/Artworks'
import { AdminEditions } from '@/pages/admin/Editions'
import { AdminEvents } from '@/pages/admin/Events'
import { AdminPosts } from '@/pages/admin/Posts'
import { AdminMedia } from '@/pages/admin/Media'
import { AdminPages } from '@/pages/admin/Pages'
import { AdminMessages } from '@/pages/admin/Messages'
import { AdminLabOrders } from '@/pages/admin/LabOrders'
import { AdminLabCatalog } from '@/pages/admin/LabCatalog'
import { AdminSettings } from '@/pages/admin/Settings'
import { AdminWaitlist } from '@/pages/admin/Waitlist'

function App() {
  return (
    <>
    <ScrollToTop />
    <Routes>
      {/* Public Routes */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/galerie" element={<Gallery />} />
        <Route path="/artistes" element={<Artists />} />
        <Route path="/artistes/:slug" element={<ArtistDetail />} />
        <Route path="/artistes/:artistSlug/oeuvres/:artworkSlug" element={<ArtworkDetail />} />
        <Route path="/editions" element={<Editions />} />
        <Route path="/evenements" element={<Events />} />
        <Route path="/evenements/:slug" element={<EventDetail />} />
        <Route path="/actualites" element={<News />} />
        <Route path="/actualites/:slug" element={<NewsDetail />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/labomaton" element={<Labomaton />} />
        <Route path="/labomaton/comment-ca-marche" element={<LabGuide />} />
        <Route path="/labomaton/creer" element={<LabStudio />} />
        <Route path="/labomaton/panier" element={<LabCart />} />
        <Route path="/labomaton/commande/:token" element={<LabOrderPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      {/* Admin Routes */}
      <Route path="/admin/login" element={<Login />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="artistes/:id?" element={<AdminArtists />} />
        <Route path="oeuvres/:id?" element={<AdminArtworks />} />
        <Route path="editions/:id?" element={<AdminEditions />} />
        <Route path="evenements/:id?" element={<AdminEvents />} />
        <Route path="actualites/:id?" element={<AdminPosts />} />
        <Route path="medias" element={<AdminMedia />} />
        <Route path="pages/:key?" element={<AdminPages />} />
        <Route path="messages/:id?" element={<AdminMessages />} />
        <Route path="commandes/:id?" element={<AdminLabOrders />} />
        <Route path="labomaton" element={<AdminLabCatalog />} />
        <Route path="reglages" element={<AdminSettings />} />
        <Route path="waitlist" element={<AdminWaitlist />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
    </>
  )
}

export default App
