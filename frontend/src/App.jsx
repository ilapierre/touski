import { Navigate, Route, Routes } from "react-router";
import TopBar from "./components/navigation/TopBar";
import GenerateRecipe from "./components/GenerateRecipe";
import Landing from "./pages/Landing";
import Profil from "./pages/Profil";
import Foods from "./pages/Foods";
import Recipes from "./pages/Recipes";
import Connexion from "./pages/Connexion";
import Inscription from "./pages/Inscription";
import Groupes from "./pages/groupes";
import FoodForm from "./pages/FoodForm";
import Abonnement from "./pages/Abonnement";
import Frigo from "./pages/Frigo";
import GroupRecipes from "./pages/GroupRecipes";

// Si pas connecté, on redirige vers la connexion
function RouteProtegee({ children }) {
  if (!localStorage.getItem("token")) {
    return <Navigate to="/connexion" />;
  }
  return children;
}

function App() {
  return (
    <>
      <TopBar />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/foods" element={<Foods />} />
        <Route path="/recipes" element={<Recipes />} />
        <Route
          path="/frigo"
          element={
            <RouteProtegee>
              <Frigo />
            </RouteProtegee>
          }
        />
        <Route
          path="/group-recipes"
          element={
            <RouteProtegee>
              <GroupRecipes />
            </RouteProtegee>
          }
        />
        <Route path="/connexion" element={<Connexion />} />
        <Route path="/inscription" element={<Inscription />} />
        <Route
          path="/profil"
          element={
            <RouteProtegee>
              <Profil />
            </RouteProtegee>
          }
        />
        <Route path="/groupes" element={<Groupes />} />
        <Route path="/abonnement" element={<Abonnement />} />
        <Route path="/foodForm" element={<FoodForm />} />
        <Route path="/foodForm/:alimentId" element={<FoodForm />} />
      </Routes>
      <GenerateRecipe />
    </>
  );
}

export default App;
