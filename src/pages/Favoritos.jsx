import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { EmptyState, ErrorState } from '../components/Estados'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import CarCard from '../components/CarCard'
import PageHeader from '../components/PageHeader'
import CarCardSkeleton from '../components/CarCardSkeleton'

export default function Favoritos() {
  const { user, concesionaria, isAdmin, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [autos, setAutos] = useState([])
  const [favoritoIds, setFavoritoIds] = useState(new Set())
  const [loading, setLoading] = useState(true)
  const [cargaError, setCargaError] = useState(false)

  async function fetchFavoritos() {
    try {
      const { data, error } = await supabase
        .from('favoritos')
        .select('auto_id, autos(*, concesionarias(nombre, ciudad, plan))')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
      if (error) throw error
      const lista = data?.map(f => f.autos).filter(Boolean) || []
      setAutos(lista)
      setFavoritoIds(new Set(lista.map(a => a.id)))
      setCargaError(false)
    } catch (err) {
      console.error('Favoritos fetchFavoritos failed:', err)
      setCargaError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (authLoading) return
    if (!user || concesionaria || isAdmin) { navigate('/'); return }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchFavoritos()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, concesionaria, isAdmin, authLoading])

  async function toggleFavorito(autoId) {
    const { error } = await supabase.from('favoritos').delete().eq('user_id', user.id).eq('auto_id', autoId)
    if (error) { toast('No se pudo quitar de favoritos. Probá de nuevo.', 'error'); return }
    setAutos(prev => prev.filter(a => a.id !== autoId))
    setFavoritoIds(prev => { const s = new Set(prev); s.delete(autoId); return s })
  }

  if (loading) return (
    <div className="page-wrapper">
      <div className="responsive-section" style={{ padding: '2rem 4rem' }}>
        <div className="cat-grilla">
          {[1, 2, 3].map(i => <CarCardSkeleton key={i} />)}
        </div>
      </div>
    </div>
  )

  return (
    <div className="page-wrapper">
      <PageHeader compacto titulo="Mis favoritos">
        <div className="page-head__dato">
          {autos.length === 0 ? 'No guardaste ningún vehículo todavía.' : `${autos.length} vehículo${autos.length !== 1 ? 's' : ''} guardado${autos.length !== 1 ? 's' : ''}`}
        </div>
      </PageHeader>

      <div className="responsive-section" style={{ padding: '2rem 4rem' }}>
        {cargaError ? (
          <ErrorState texto="No pudimos cargar tus favoritos. Revisá tu conexión." onRetry={() => { setLoading(true); fetchFavoritos() }} />
        ) : autos.length === 0 ? (
          <EmptyState titulo="Ningún favorito aún" texto="Explorá el catálogo y guardá los vehículos que te interesen." accion="Ver catálogo" to="/catalogo" />
        ) : (
          <div className="cat-grilla">
            {autos.map(a => (
              <CarCard key={a.id} auto={a} isFavorito={favoritoIds.has(a.id)} onToggleFavorito={toggleFavorito} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
