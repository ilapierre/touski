import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, jest } from "vitest";
import FoodForm from "./FoodForm.jsx";
import { MemoryRouter, useParams, useNavigate } from "react-router-dom";
import "@testing-library/jest-dom";

// Mock des dépendances
vi.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useParams: vi.fn(),
  useNavigate: vi.fn(),
}));

describe("Composant FoodForm", () => {
  const mockNavigate = vi.fn();
  const mockSetItem = vi.fn();
  const mockGetItem = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    globalThis.fetch = vi.fn();

    // Mock de localStorage
    Storage.prototype.getItem = mockGetItem;
    Storage.prototype.setItem = mockSetItem;

    // Mock des hooks react-router-dom
    useParams.mockReturnValue({ alimentId: undefined });
    useNavigate.mockReturnValue(mockNavigate);

    // Mock de fetch pour récupérer les données de l'utilisateur
    globalThis.fetch.mockImplementation((url) => {
      if (url === "/api/auth/moi") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ email: "test@example.com" }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({}),
      });
    });
  });

  it("redirige vers la page de connexion si l'utilisateur n'est pas connecté", () => {
    mockGetItem.mockImplementation((key) => {
      if (key === "token") return null;
      return null;
    });

    render(
      <MemoryRouter>
        <FoodForm />
      </MemoryRouter>
    );

    expect(mockNavigate).toHaveBeenCalledWith("/connexion");
  });
//Affichage du formulaire lorque l'utilisateur est connecté
  it("Affiche le formulaire d'ajout d'aliment", async () => {
    mockGetItem.mockImplementation((key) => {
      if (key === "token") return "test-token";
      return null;
    });

    render(
      <MemoryRouter>
        <FoodForm />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Ajouter un aliment")).toBeInTheDocument();
      expect(screen.getByLabelText("Nom*")).toBeInTheDocument();
      expect(screen.getByLabelText("Calories*")).toBeInTheDocument();
      expect(screen.getByLabelText("Gras*")).toBeInTheDocument();
      expect(screen.getByLabelText("Protéines*")).toBeInTheDocument();
      expect(screen.getByLabelText("Glucides*")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Ajouter" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Annuler" })).toBeInTheDocument();
    });
  });

  it("affiche le formulaire de modification d'aliment lorsque alimentId est fourni", async () => {
    mockGetItem.mockImplementation((key) => {
      if (key === "token") return "test-token";
      if (key === "aliments") {
        return JSON.stringify([
          { id: "1", nom: "Pomme", calories: "52", gras: "0", proteines: "0", glucides: "14" },
        ]);
      }
      return null;
    });

    useParams.mockReturnValue({ alimentId: "1" });

    render(
      <MemoryRouter>
        <FoodForm />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Modification : Pomme")).toBeInTheDocument();
      expect(screen.getByDisplayValue("Pomme")).toBeInTheDocument();
      expect(screen.getByDisplayValue("52")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Modifier" })).toBeInTheDocument();
    });
  });

  it("affiche une erreur si le formulaire est soumis avec des champs vides", async () => {
    mockGetItem.mockImplementation((key) => {
      if (key === "token") return "test-token";
      return null;
    });

    render(
      <MemoryRouter>
        <FoodForm />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() => {
      expect(screen.getByText("Le nom est requis !")).toBeInTheDocument();
    });
  });

  it("affiche une erreur si les valeurs numériques ne sont pas des entiers valides", async () => {
    mockGetItem.mockImplementation((key) => {
      if (key === "token") return "test-token";
      return null;
    });

    render(
      <MemoryRouter>
        <FoodForm />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText("Nom*"), { target: { value: "Banane" } });
    fireEvent.change(screen.getByLabelText("Calories*"), { target: { value: "52.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() => {
      expect(screen.getByText("Veuillez entrer un nombre entier de calories valide !")).toBeInTheDocument();
    });
  });

  it("Soumet le formulaire avec succès si les données sont valides (ajout)", async () => {
    mockGetItem.mockImplementation((key) => {
      if (key === "token") return "test-token";
      return null;
    });

    render(
      <MemoryRouter>
        <FoodForm />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText("Nom*"), { target: { value: "Banane" } });
    fireEvent.change(screen.getByLabelText("Calories*"), { target: { value: "105" } });
    fireEvent.change(screen.getByLabelText("Gras*"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Protéines*"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Glucides*"), { target: { value: "27" } });

    fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));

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
      expect(screen.getByText('Aliment "Banane" ajouté avec succès !')).toBeInTheDocument();
    });
  });

  it("Soumet le formulaire avec succès si les données sont valides (modification)", async () => {
    mockGetItem.mockImplementation((key) => {
      if (key === "token") return "test-token";
      if (key === "aliments") {
        return JSON.stringify([
          { id: "1", nom: "Pomme", calories: "52", gras: "0", proteines: "0", glucides: "14" },
        ]);
      }
      return null;
    });

    useParams.mockReturnValue({ alimentId: "1" });

    render(
      <MemoryRouter>
        <FoodForm />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText("Nom*"), { target: { value: "Pomme Modifiée" } });
    fireEvent.click(screen.getByRole("button", { name: "Modifier" }));

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/foods/1",
        expect.objectContaining({
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer test-token",
          },
          body: JSON.stringify({
            nom: "Pomme Modifiée",
            calories: "52",
            gras: "0",
            proteines: "0",
            glucides: "14",
          }),
        })
      );
      expect(screen.getByText('Aliment "Pomme Modifiée" modifié avec succès !')).toBeInTheDocument();
    });
  });

  it("le bouton 'Annuler' redirige vers la page précédente", () => {
    mockGetItem.mockImplementation((key) => {
      if (key === "token") return "test-token";
      return null;
    });

    render(
      <MemoryRouter>
        <FoodForm />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(mockNavigate).toHaveBeenCalledWith(-1); // -1 pour revenir en arrière
  });
});