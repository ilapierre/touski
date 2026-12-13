import "./FoodForm.css";
import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useNavigate } from "react-router";

const API_URL = "/api";

const FoodForm = () => {
  const { alimentId } = useParams();

  const [formData, setFormData] = useState(() => {
    if (alimentId) {
      const storedFoods = JSON.parse(localStorage.getItem("aliments")) || [];
      const foodToEdit = storedFoods.find(
        (aliment) => aliment.id === alimentId,
      );
      if (foodToEdit) {
        return foodToEdit;
      }
    }
    return {
      nom: "",
      image_url: "",
      calories: "0",
      gras: "0",
      proteines: "0",
      glucides: "0",
    };
  });
  const [error, setError] = useState({});
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState("");
  const navigate = useNavigate();
  const token = localStorage.getItem("token");
  const isLoggedIn = !!token;
  const [fichier, setFichier] = useState(null);
  const [fichierImage, setFichierImage] = useState(null);



  useEffect(() => {
    if (alimentId) {
      document.title = `Modification : ${formData.nom}`;
    } else {
      document.title = "Ajouter un aliment";
    }

    const fetchData = async () => {
      try {
        setIsLoading(true);
        const userResponse = await fetch("/api/auth/moi", {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (userResponse.ok) {
          const userData = await userResponse.json();
          setCurrentUserEmail(userData.email);
        }
      } catch (error) {
        setError("Erreur lors de la connexion au serveur. Veuillez réessayer.")
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [alimentId, formData.nom, navigate, isLoggedIn, token]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: name === "quantite" ? parseInt(value) || 0 : value,
    });
    if (e.target.files && e.target.files[0]) {
      setFichierImage(e.target.files[0]);
      setFichier(URL.createObjectURL(e.target.files[0]));
    }
  };

  const validate = () => {
    let errs = {};
    if (!formData.nom.trim()) errs.nom = "Le nom est requis !";
    const estEntier = (v) => {
      const n = Number(v);
      return String(v).trim() !== "" && Number.isInteger(n) && n >= 0;
    };
    if (!estEntier(formData.calories))
      errs.calories = "Veuillez entrer un nombre entier de calories valide !";
    if (!estEntier(formData.gras))
      errs.gras = "Veuillez entrer une quantité entière de gras valide !";
    if (!estEntier(formData.proteines))
      errs.proteines = "Veuillez entrer une quantité entière de protéines valide !";
    if (!estEntier(formData.glucides))
      errs.glucides = "Veuillez entrer une quantité entière de glucides valide !";
    setError(errs);
    setIsLoading(false);
    return Object.keys(errs).length === 0;
  };

  const donnees = { name: formData.nom, calories: Number(formData.calories), fat: Number(formData.gras), proteines: Number(formData.proteines), carbohydrates: Number(formData.glucides) };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setMessage("");
    setError({});
    setIsLoading(true);

    if (!isLoggedIn) {
      navigate("/connexion");
      setIsLoading(false);
      return;
    }

    let storedFoods = JSON.parse(localStorage.getItem("aliments")) || [];
    if (alimentId) {
      try {
        const res = await fetch(`${API_URL}/foods/${alimentId}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(formData),
        });
        const data = await res.json();
        if (res.ok) {
          const misAJour = storedFoods.map((aliment) =>
            aliment.id === alimentId ? formData : aliment,
          );
          localStorage.setItem("aliments", JSON.stringify(misAJour));
          setMessage(`Aliment "${formData.nom}" modifié avec succès !`);
        } else {
          setError(data.error || "Erreur ! L'aliment n'a pu être modifié.");
        }
      } catch (error) {
        setError("Erreur lors de la connexion au serveur. Veuillez réessayer.");
      } finally {
        setIsLoading(false);
      }
    } else {
      try {
        const res = await fetch(`${API_URL}/foods/addFood`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(donnees),
        });
        const data = await res.json();
        if (res.ok) {
          if (fichierImage) {
            const body = new FormData();
            body.append("image", fichierImage);
            const resImage = await fetch(`${API_URL}/foods/${data.data.id}/image`, {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
              body,
            });
            if (!resImage.ok) {
              const dataImage = await resImage.json().catch(() => ({}));
              setError(dataImage.detail || "Aliment ajouté, mais l'envoi de l'image a échoué.");
              return;
            }
          }
          setMessage(`Aliment "${formData.nom}" ajouté avec succès !`);
        } else {
          setError(data.detail || "Erreur ! L'aliment n'a pas pu être ajouté.");
        }
      } catch (error) {
        setError("Erreur lors de la connexion au serveur. Veuillez réessayer.");
      } finally {
        setIsLoading(false);
      }
    }
  };
  return (
    <div className="form-container">
      <h2 className="title">
        {alimentId ? "Modifier l'aliment" : "Ajouter un aliment"}
      </h2>
      <form onSubmit={handleSubmit}>
        <div className="control">
          <label>Nom</label>
          <input
            type="text"
            name="nom"
            value={formData.nom}
            onChange={handleChange}
            required
          />
          {error.nom && <span className="error">{error.nom}</span>}
        </div>

        <div className="control">
          <label>URL de l'image</label>
          <input
            type="file"
            name="food_image"
            onChange={handleChange}
          /> {fichier && <img src={fichier} />}
        </div>

        <div className="control">
          <label>Calories (kcal)</label>
          <input
            type="text"
            name="calories"
            value={formData.calories}
            onChange={handleChange}
          />
          {error.calories && <span className="error">{error.calories}</span>}
        </div>

        <div className="control">
          <label>Gras (g)</label>
          <input
            type="text"
            name="gras"
            value={formData.gras}
            onChange={handleChange}
          />
          {error.gras && <span className="error">{error.gras}</span>}
        </div>

        <div className="control">
          <label>Protéines (g)</label>
          <input
            type="text"
            name="proteines"
            value={formData.proteines}
            onChange={handleChange}
          />
          {error.proteines && (
            <span className="error">{error.proteines}</span>
          )}
        </div>

        <div className="control">
          <label>Glucides (g)</label>
          <input
            type="text"
            name="glucides"
            value={formData.glucides}
            onChange={handleChange}
          />
          {error.glucides && <span className="error">{error.glucides}</span>}
        </div>

        {message && <span className="success">{message}</span>}
        {typeof error === "string" && <span className="error">{error}</span>}

        <div className="btn_actions">
          <button type="submit" className="btn_submit">
            Enregistrer
          </button>
          <button type="button" className="btn_cancel" onClick={() => navigate("/")}>
            Annuler
          </button>
        </div>
      </form>
    </div>
  );
};
export default FoodForm;
