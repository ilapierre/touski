import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import FoodForm from "./FoodForm.jsx";
import Foods from "./Foods.jsx";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router";

describe("Composant aliments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    globalThis.fetch = vi.fn();
  });
//La page d'aliments lorsque l'utilisateur est connecté

//La page d'aliments lorsque l'utilisateur n'est pas connecté
//Le formulaire d'ajout/modification d'aliment lorsque l'utilisateur n'est pas connecté
//Le formulaire d'ajout/modification d'aliment lorsque l'utilisateur est connecté
//Ajout d'un aliment
//Modification d'un aliment

});
