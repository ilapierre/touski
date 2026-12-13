import "./Profil.css";
import photoProfilDefault from "../assets/photo-profil-vide.jpg";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import RestrictionModal from "../components/RestrictionModal";
import { useRestrictions } from "../restrictions";

const API_URL = "/api";

function Profil() {
  const [user, setUser] = useState(null);
  const [edition, setEdition] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [apercuPhoto, setApercuPhoto] = useState(null);
  const [fichierPhoto, setFichierPhoto] = useState(null);
  const [erreur, setErreur] = useState("");
  const navigate = useNavigate();

  //pour les restrictions
  const [showModal, setShowModal] = useState(false);
  const [restrictions, setRestrictions] = useState([]); // clés (ex. "nuts")
  const { label: libelle } = useRestrictions();

  useEffect(() => {
    async function chargerProfil() {
      const res = await fetch(`${API_URL}/auth/moi`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      if (res.status === 401) {
        localStorage.removeItem("token");
        navigate("/connexion");
        return;
      }
      setUser(await res.json());
    }
    chargerProfil();
  }, [navigate]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    async function chargerRestrictions() {
      const res = await fetch(
        `${API_URL}/restrictions/${userId}/restrictions`,
        {
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        },
      );
      if (res.ok) setRestrictions((await res.json()).restrictions);
    }
    chargerRestrictions();
  }, [userId]);

  const [groupes, setGroupes] = useState([]);

  useEffect(() => {
    async function chargerGroupes() {
      const res = await fetch(`${API_URL}/groupes/`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      console.log("groupes :", data);
      setGroupes(Array.isArray(data) ? data : (data.groupes ?? []));
    }
    chargerGroupes();
  }, []);

  function ouvrirEdition() {
    setForm({ name: user.name, email: user.email, password: "" });
    setErreur("");
    setEdition(true);
  }

  function annuler() {
    setApercuPhoto(null);
    setFichierPhoto(null);
    setEdition(false);
  }

  function changerPhoto(e) {
    const fichier = e.target.files[0];
    if (fichier) {
      setFichierPhoto(fichier);
      setApercuPhoto(URL.createObjectURL(fichier));
    }
  }

  async function enregistrer(e) {
    e.preventDefault();
    setErreur("");

    const donnees = { name: form.name, email: form.email };
    if (form.password) {
      donnees.password = form.password;
    }

    const res = await fetch(`${API_URL}/users/moi`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localStorage.getItem("token")}`,
      },
      body: JSON.stringify(donnees),
    });

    if (res.status === 401) {
      localStorage.removeItem("token");
      navigate("/connexion");
      return;
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErreur(
        typeof data.detail === "string"
          ? data.detail
          : "Erreur lors de la modification",
      );
      return;
    }

    let userMaj = await res.json();

    if (fichierPhoto) {
      const formData = new FormData();
      formData.append("photo", fichierPhoto);

      const resPhoto = await fetch(`${API_URL}/users/moi/photo`, {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: formData,
      });

      if (!resPhoto.ok) {
        const data = await resPhoto.json().catch(() => ({}));
        setErreur(data.detail || "Erreur lors de l'envoi de la photo");
        return;
      }
      userMaj = await resPhoto.json();
    }

    setUser(userMaj);
    setApercuPhoto(null);
    setFichierPhoto(null);
    setEdition(false);
  }

  if (!user) {
    return (
      <main className="profil">
        <p>Chargement...</p>
      </main>
    );
  }

  return (
    <main className="profil">
      <form className="profil-entete" onSubmit={enregistrer}>
        <div className="profil-photo-conteneur">
          <img
            src={apercuPhoto || user.photo || photoProfilDefault}
            alt="Photo de profil"
            className="profil-photo"
          />
          {edition && (
            <label className="profil-photo-plus">
              +
              <input
                type="file"
                accept="image/*"
                onChange={changerPhoto}
                hidden
              />
            </label>
          )}
        </div>

        <div className="profil-infos">
          {edition ? (
            <>
              <label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </label>
              <label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </label>
              <label>
                <input
                  type="password"
                  value={form.password}
                  placeholder="Laisser vide pour ne pas changer (mot de passe)"
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                />
              </label>
              {erreur && <p className="profil-erreur">{erreur}</p>}
            </>
          ) : (
            <>
              <h2>{user.name}</h2>
              <p className="profil-email">{user.email}</p>
            </>
          )}
        </div>

        {edition ? (
          <div className="profil-boutons">
            <button type="submit" className="login-button">
              Enregistrer
            </button>
            <button type="button" onClick={annuler}>
              Annuler
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="login-button"
            onClick={ouvrirEdition}
          >
            Modifier
          </button>
        )}
      </form>

      <section className="profil-section">
        <h3>Mes restrictions alimentaires :</h3>
        {restrictions.length === 0 ? (
          <p className="profil-vide">Aucune restriction pour l'instant.</p>
        ) : (
          <ul>
            {restrictions.map((key) => (
              <li key={key}>{libelle(key)}</li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className="profil-restrictions-btn"
          onClick={() => setShowModal(true)}
        >
          <span aria-hidden="true">✎</span> Modifier
        </button>
      </section>

      {showModal && (
        <RestrictionModal
          userId={user.id}
          selected={restrictions}
          onClose={() => setShowModal(false)}
          onSaved={setRestrictions}
        />
      )}

      <section className="profil-section">
        <h3>Groupe :</h3>
        {groupes.length > 0 ? (
          groupes.map((groupe) => (
            <Link key={groupe.id} to="/groupes" className="profil-groupe-carte">
              {groupe.name}
            </Link>
          ))
        ) : (
          <p className="profil-vide">Aucun groupe pour l'instant.</p>
        )}
      </section>

      <section className="profil-section profil-frigo">
        <h3>Mon frigo :</h3>
        <p className="profil-subtitle">Tout ce qu'il vous reste sous la main</p>
        <Link to="/frigo" className="profil-frigo-carte">
          <span className="profil-magnet profil-magnet-1" aria-hidden="true">
            🥕
          </span>
          <span className="profil-magnet profil-magnet-2" aria-hidden="true">
            🍅
          </span>
          <span className="profil-magnet profil-magnet-3" aria-hidden="true">
            🧀
          </span>
          Voir le contenu
        </Link>
      </section>

      <section className="profil-section profil-group-recipes">
        <h3>Mes recettes favorites :</h3>
        <p className="profil-subtitle">Vos coups de cœur à refaire</p>
        <Link to="/group-recipes" className="profil-group-recipes-card">
          <span className="profil-group-recipes-heart" aria-hidden="true">
            ♥
          </span>
          <span className="profil-group-recipes-lines" aria-hidden="true" />
          Voir les recettes
        </Link>
      </section>
    </main>
  );
}

export default Profil;
