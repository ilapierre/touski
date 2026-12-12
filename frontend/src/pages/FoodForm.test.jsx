import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";
import FoodForm from "./FoodForm.jsx";

const { mockNavigate, mockUseParams } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockUseParams: vi.fn(),
}));

vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => mockNavigate,
}));

vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal()),
  useParams: () => mockUseParams(),
}));

const jsonResponse = (body, ok = true) =>
  Promise.resolve({ ok, json: () => Promise.resolve(body) });

const mockFetch = (overrides = {}) => {
  globalThis.fetch = vi.fn((url, options) => {
    if (overrides[url]) return overrides[url](options);
    if (url === "/api/auth/moi") return jsonResponse({ email: "test@example.com" });
    return jsonResponse({});
  });
};

const appelsVers = (url) =>
  globalThis.fetch.mock.calls.filter(([u]) => u === url);

const connecter = () => localStorage.setItem("token", "test-token");

const renderForm = () =>
  render(
    <MemoryRouter>
      <FoodForm />
    </MemoryRouter>
  );

const champ = (name) => document.querySelector(`input[name="${name}"]`);

const remplir = (valeurs) =>
  Object.entries(valeurs).forEach(([name, value]) =>
    fireEvent.change(champ(name), { target: { value } })
  );

const soumettre = () =>
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

const POMME = { id: "1", nom: "Pomme", calories: "52", gras: "0", proteines: "0", glucides: "14" };

describe("Composant FoodForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockUseParams.mockReturnValue({ alimentId: undefined });
    mockFetch();
    globalThis.URL.createObjectURL = vi.fn(() => "blob:apercu");
  });

  afterEach(() => {
    cleanup();
  });

  describe("Affichage", () => {
    it("affiche le formulaire d'ajout d'aliment", () => {
      connecter();
      renderForm();

      expect(screen.getByRole("heading", { name: "Ajouter un aliment" })).toBeInTheDocument();
      expect(document.title).toBe("Ajouter un aliment");
      expect(screen.getByText("Nom")).toBeInTheDocument();
      expect(screen.getByText("Calories (kcal)")).toBeInTheDocument();
      expect(screen.getByText("Gras (g)")).toBeInTheDocument();
      expect(screen.getByText("Protéines (g)")).toBeInTheDocument();
      expect(screen.getByText("Glucides (g)")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Enregistrer" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Annuler" })).toBeInTheDocument();
    });

    it("initialise les valeurs numériques à 0 et le nom vide en mode ajout", () => {
      connecter();
      renderForm();

      expect(champ("nom")).toHaveValue("");
      expect(champ("calories")).toHaveValue("0");
      expect(champ("gras")).toHaveValue("0");
      expect(champ("proteines")).toHaveValue("0");
      expect(champ("glucides")).toHaveValue("0");
    });

    it("affiche le formulaire de modification pré-rempli lorsque alimentId est fourni", () => {
      connecter();
      localStorage.setItem("aliments", JSON.stringify([POMME]));
      mockUseParams.mockReturnValue({ alimentId: "1" });

      renderForm();

      expect(screen.getByRole("heading", { name: "Modifier l'aliment" })).toBeInTheDocument();
      expect(document.title).toBe("Modification : Pomme");
      expect(screen.getByDisplayValue("Pomme")).toBeInTheDocument();
      expect(screen.getByDisplayValue("52")).toBeInTheDocument();
      expect(screen.getByDisplayValue("14")).toBeInTheDocument();
    });

    it("récupère l'utilisateur courant avec le token au chargement", async () => {
      connecter();
      renderForm();

      await waitFor(() => {
        expect(globalThis.fetch).toHaveBeenCalledWith("/api/auth/moi", {
          headers: { Authorization: "Bearer test-token" },
        });
      });
    });
  });

  describe("Validation", () => {
    it("affiche une erreur si le nom est vide (espaces seulement)", async () => {
      connecter();
      renderForm();

      remplir({ nom: "   " });
      soumettre();

      expect(await screen.findByText("Le nom est requis !")).toBeInTheDocument();
      expect(appelsVers("/api/foods/addFood")).toHaveLength(0);
    });

    it("affiche une erreur si les calories ne sont pas un entier valide", async () => {
      connecter();
      renderForm();

      remplir({ nom: "Banane", calories: "52.5" });
      soumettre();

      expect(
        await screen.findByText("Veuillez entrer un nombre entier de calories valide !")
      ).toBeInTheDocument();
      expect(appelsVers("/api/foods/addFood")).toHaveLength(0);
    });

    it("affiche une erreur si une valeur est négative", async () => {
      connecter();
      renderForm();

      remplir({ nom: "Banane", gras: "-5" });
      soumettre();

      expect(
        await screen.findByText("Veuillez entrer une quantité entière de gras valide !")
      ).toBeInTheDocument();
    });

    it("affiche plusieurs erreurs en même temps", async () => {
      connecter();
      renderForm();

      remplir({ nom: "Banane", proteines: "abc", glucides: "" });
      soumettre();

      expect(
        await screen.findByText("Veuillez entrer une quantité entière de protéines valide !")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Veuillez entrer une quantité entière de glucides valide !")
      ).toBeInTheDocument();
    });
  });
//Formulaire lorsque l'utilisateur n'est pas connecté
  describe("Utilisateur non connecté", () => {
    it("redirige vers /connexion à la soumission et n'appelle pas l'API", async () => {
      renderForm(); 

      remplir({ nom: "Banane" });
      soumettre();

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith("/connexion");
      });
      expect(appelsVers("/api/foods/addFood")).toHaveLength(0);
    });
  });
//Ajout d'un aliment
  describe("Ajout", () => {
    it("soumet le formulaire avec succès si les données sont valides", async () => {
      connecter();
      renderForm();

      remplir({
        nom: "Banane",
        calories: "105",
        gras: "0",
        proteines: "1",
        glucides: "27",
      });
      soumettre();

      await waitFor(() => {
        expect(globalThis.fetch).toHaveBeenCalledWith(
          "/api/foods/addFood",
          expect.objectContaining({
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer test-token",
            },
            body: JSON.stringify({
              name: "Banane",
              calories: 105,
              fat: 0,
              proteines: 1,
              carbohydrates: 27,
            }),
          })
        );
      });
      expect(await screen.findByText('Aliment "Banane" ajouté avec succès !')).toBeInTheDocument();
    });

    it("affiche un aperçu puis envoie l'image après la création de l'aliment", async () => {
      connecter();
      mockFetch({
        "/api/foods/addFood": () => jsonResponse({ data: { id: 42 } }),
        "/api/foods/42/image": () => jsonResponse({}),
      });
      renderForm();

      const fichier = new File(["contenu"], "banane.png", { type: "image/png" });
      fireEvent.change(champ("food_image"), { target: { files: [fichier] } });

      await waitFor(() => {
        expect(document.querySelector("img")).toHaveAttribute("src", "blob:apercu");
      });

      remplir({ nom: "Banane" });
      soumettre();

      await waitFor(() => {
        expect(appelsVers("/api/foods/42/image")).toHaveLength(1);
      });

      const [, options] = appelsVers("/api/foods/42/image")[0];
      expect(options.method).toBe("POST");
      expect(options.headers).toEqual({ Authorization: "Bearer test-token" });
      expect(options.body).toBeInstanceOf(FormData);
      expect(options.body.get("image").name).toBe("banane.png");

      expect(await screen.findByText('Aliment "Banane" ajouté avec succès !')).toBeInTheDocument();
    });

    it("affiche l'erreur du serveur si l'ajout échoue", async () => {
      connecter();
      mockFetch({
        "/api/foods/addFood": () => jsonResponse({ detail: "Cet aliment existe déjà." }, false),
      });
      renderForm();

      remplir({ nom: "Banane" });
      soumettre();

      expect(await screen.findByText("Cet aliment existe déjà.")).toBeInTheDocument();
      expect(screen.queryByText(/ajouté avec succès/)).not.toBeInTheDocument();
    });

    it("affiche une erreur de connexion si le serveur est injoignable", async () => {
      connecter();
      mockFetch({
        "/api/foods/addFood": () => Promise.reject(new Error("réseau")),
      });
      renderForm();

      remplir({ nom: "Banane" });
      soumettre();

      expect(
        await screen.findByText("Erreur lors de la connexion au serveur. Veuillez réessayer.")
      ).toBeInTheDocument();
    });
  });
//Modification d'un aliment
  describe("Modification", () => {
    it("soumet le formulaire avec succès si les données sont valides", async () => {
      connecter();
      localStorage.setItem("aliments", JSON.stringify([POMME]));
      mockUseParams.mockReturnValue({ alimentId: "1" });
      renderForm();

      remplir({ nom: "Pomme Modifiée" });
      soumettre();

      await waitFor(() => {
        expect(appelsVers("/api/foods/1")).toHaveLength(1);
      });

      const [, options] = appelsVers("/api/foods/1")[0];
      expect(options.method).toBe("PUT");
      expect(options.headers).toEqual({
        "Content-Type": "application/json",
        Authorization: "Bearer test-token",
      });
      expect(JSON.parse(options.body)).toEqual({
        id: "1",
        nom: "Pomme Modifiée",
        calories: "52",
        gras: "0",
        proteines: "0",
        glucides: "14",
      });

      expect(
        await screen.findByText('Aliment "Pomme Modifiée" modifié avec succès !')
      ).toBeInTheDocument();
    });

    it("affiche l'erreur du serveur si la modification échoue", async () => {
      connecter();
      localStorage.setItem("aliments", JSON.stringify([POMME]));
      mockUseParams.mockReturnValue({ alimentId: "1" });
      mockFetch({
        "/api/foods/1": () => jsonResponse({ error: "Accès refusé." }, false),
      });
      renderForm();

      soumettre();

      expect(await screen.findByText("Accès refusé.")).toBeInTheDocument();
    });
  });

  describe("Annulation", () => {
    it("le bouton 'Annuler' redirige vers la page d'accueil", () => {
      connecter();
      renderForm();

      fireEvent.click(screen.getByRole("button", { name: "Annuler" }));

      expect(mockNavigate).toHaveBeenCalledWith("/");
    });
  });
});
