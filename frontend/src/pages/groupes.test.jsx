import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import Groupes from "./groupes";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router";

describe("Composant groupes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    globalThis.fetch = vi.fn();
  });

  // Affichage de la création de groupe
  // Arrange
  it("affiche le formulaire de création si aucun groupe n'est pas actif.", () => {
    // Act
    render(
      <MemoryRouter>
        <Groupes groupeId={null} />
      </MemoryRouter>,
    );

    // Assert
    expect(screen.getByText("Créer un groupe")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Nom du groupe")).toBeInTheDocument();
    expect(screen.getByText("Créer")).toBeInTheDocument();

    // Erreur dans la gestion du groupes d'utilisateur : [UPD]Erreur où le owner ne pouvait pas supprimer.
  });

  // Insertion du nom de groupe
  it("insertion d'un nom de groupe", () => {
    render(
      <MemoryRouter>
        <Groupes groupeId={null} />
      </MemoryRouter>,
    );

    const input = screen.getByPlaceholderText("Nom du groupe");
    fireEvent.change(input, { target: { value: "Mon Groupe" } });

    expect(input.value).toBe("Mon Groupe");
  });

  // Affichage de la page liste groupe
  it("affiche la liste apès avoir saisi un nom et l'appui sur le bouton", async () => {
    localStorage.setItem("token", "test-token");

    fetch
      .mockResolvedValueOnce({
        ok: true,
        text: () => JSON.stringify({ id: 1, name: "Mon Groupe" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { id: 1, email: "test1@test.com", nickname: null, role: "owner" },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ email: "test1@test.com" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ name: "Mon Groupe" }),
      });

    render(
      <MemoryRouter>
        <Groupes groupeId={null} />
      </MemoryRouter>,
    );

    const input = screen.getByPlaceholderText("Nom du groupe");
    const bouton = screen.getByText("Créer");

    fireEvent.change(input, { target: { value: "Mon Groupe" } });
    fireEvent.click(bouton);

    expect(await screen.findByText("Membres")).toBeInTheDocument();
    expect(await screen.findByText("Profile")).toBeInTheDocument();
    expect(screen.getByRole("button", {name: "Supprimer Groupe"})).toBeInTheDocument();
    expect(screen.getByRole("button", {name: "Inviter un membre"})).toBeInTheDocument();
  });

  // Bouton inviter un membre
  it("affiche un message d'erreur si aucun utilisateur n'existe avec le courriel saisi ", async () => {
    const userEmail = "123@test.com";
    localStorage.setItem("token", "test-token");
    localStorage.setItem("activeGroupId", "1");

    fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { id: 1, email: userEmail, nickname: null, role: "owner" },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ email: userEmail }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ name: "Mon Groupe" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          detail: "Utilisateurs introuvable",
        }),
      });

    render(
      <MemoryRouter>
        <Groupes groupeId={1} />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByText("Inviter un membre"));
    fireEvent.change(screen.getByPlaceholderText("Entrez le courriel de l'invité"), {
      target: { value: "testcourriel@test.com"},
    });
    fireEvent.change(screen.getByPlaceholderText("Surnom"), {
      target: { value: "Testing"},
    });
    fireEvent.click(screen.getByText("Ajouter"));
    
    expect(await screen.findByText("Utilisateurs introuvable"));
    expect(screen.getByPlaceholderText("Entrez le courriel de l'invité")).toBeInTheDocument;
  });

it("ajout un membre lorsque le courriel existe et que la requête réussit", async () => {
  const userEmail = "123@test.com";
  localStorage.setItem("token", "test-token");
  localStorage.setItem("activeGroupId", "1");

  fetch
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [{ id: 1, email: userEmail, nickname: null, role: "owner"}],
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ email: userEmail}),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ name: "Mon Groupe"}),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        membre: { id: 2, email: "321@test.com", nickname: "Testing", role: "standart"},
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [
        { id: 1, email: userEmail, nickname: null, role: "owner"},
        { id: 2, email: "321@test.com", nickname: "Testing", role: "standart"},
      ],
    });

    render(
      <MemoryRouter>
        <Groupes groupeId={1} />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText("Inviter un membre"));
    fireEvent.change(screen.getByPlaceholderText("Entrez le courriel de l'invité"), {
      target: { value: "321@test.com"},
    });
    fireEvent.change(screen.getByPlaceholderText("Surnom"), {
      target: { value: "Testing"},
    });
    fireEvent.click(screen.getByText("Ajouter"));

    expect(await screen.findByText("321@test.com")).toBeInTheDocument();
    expect(await screen.findByText("Testing")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Entrez le courriel de l'invité")).not.toBeInTheDocument();
});

// Page d'ajout en tant que propriétaire
it("affiche le courriel, le surnom, le sélecteur de rôle et le bouton Retirer pour le nouveau membre", async () => {
  const userEmail = "123@test.com";
  localStorage.setItem("token", "test-token");
  localStorage.setItem("activeGroupId", "1");

  fetch
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [{ id: 1, email: userEmail, nickname: null, role: "owner"}],
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ email: userEmail}),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ name: "Mon Groupe"}),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        membre: { id: 2, email: "321@test.com", nickname: "Testing", role: "standart"},
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [
        { id: 1, email: userEmail, nickname: null, role: "owner"},
        { id: 2, email: "321@test.com", nickname: "Testing", role: "standart"},
      ],
    });

    render(
      <MemoryRouter>
        <Groupes groupeId={1} />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText("Inviter un membre"));
    fireEvent.change(screen.getByPlaceholderText("Entrez le courriel de l'invité"), {
      target: {value: "321@test.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Surnom"), {
      target: { value: "Testing",}
    });
    fireEvent.click(screen.getByText("Ajouter"));

    expect(await screen.findByText("321@test.com")).toBeInTheDocument();
    expect(await screen.findByText("Testing")).toBeInTheDocument();

    const roleSelect =  screen.getByRole("combobox");
    expect(roleSelect).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Propriétaire"})).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Privilégie"})).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Standard"})).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retirer"})).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Supprimer Groupe"})).toBeInTheDocument();
});

// Page d'ajout en tant que privilégie
it("affiche le courriel, le surnom, le sélecteur de rôle et le btn Retirer sans le btn de Supprime Groupe", async () => {
  const userEmail = "123@test.com";
  localStorage.setItem("token", "test-token");
  localStorage.setItem("activeGroupId", "1");

  fetch
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [{ id: 1, email: userEmail, nickname: null, role: "privileged"}],
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ email: userEmail}),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ name: "Mon Groupe"}),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        membre: { id: 2, email: "321@test.com", nickname: "Testing", role: "standard"},
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [
        { id: 1, email: userEmail, nickname: null, role: "privileged"},
        { id: 2, email: "321@test.com", nickname: "Testing", role: "standard"},
      ],
    });

    render(
      <MemoryRouter>
        <Groupes groupeId={1} />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText("Inviter un membre"));
    fireEvent.change(screen.getByPlaceholderText("Entrez le courriel de l'invité"), {
      target: {value: "321@test.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Surnom"), {
      target: { value: "Testing",}
    });
    fireEvent.click(screen.getByText("Ajouter"));

    expect(await screen.findByText("321@test.com")).toBeInTheDocument();
    expect(await screen.findByText("Testing")).toBeInTheDocument();

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retirer" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Supprimer Groupe" })).not.toBeInTheDocument();
});

// Page d'ajout en tant que standard
it("affiche seulement la liste des membres", async () => {
  const userEmail = "123@test.com";
  localStorage.setItem("token", "test-token");
  localStorage.setItem("activeGroupId", "1");

  fetch
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [
        { id: 1, email: userEmail, nickname: null, role: "standard"},
        { id: 2, email: "321@test.com", nickname: "Testing", role: "owner"},
      ],
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ email: userEmail}),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ name: "Mon Groupe"}),
    });

    render(
      <MemoryRouter>
        <Groupes groupeId={1} />
      </MemoryRouter>
    );

    expect(await screen.findByText("321@test.com")).toBeInTheDocument();
    expect(screen.getByText("Testing")).toBeInTheDocument();
    expect(screen.queryByText("Inviter un membre")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retirer" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Supprimer Groupe" })).not.toBeInTheDocument();
})

// Transfer le rôle Owner à un autre
it("met à jour le nouveau propriétaire et mettre l'ancien propriétaire en standard", async () => {
  const userEmail = "123@test.com";
  localStorage.setItem("token", "test-token");
  localStorage.setItem("activeGroupId", "1");

  fetch
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [
        { id: 1, email: userEmail, nickname: null, role: "owner" },
        { id: 2, email: "321@test.com", nickname: "Testing", role: "standard" },
      ],
    })
    .mockResolvedValueOnce({ 
      ok: true, 
      json: async () => ({ email: userEmail }) 
    })
    .mockResolvedValueOnce({
      ok: true, 
      json: async () => ({ name: "Mon Groupe" }) 
    })
    // Mettre le membre en owner
    .mockResolvedValueOnce({ 
      ok: true, 
      json: async () => ({}) 
    })
    // Mettre l'ancien owner en standard
    .mockResolvedValueOnce({ 
      ok: true, 
      json: async () => ({}) 
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [
        { id: 1, email: userEmail, nickname: null, role: "standard" },
        { id: 2, email: "321@test.com", nickname: "Testing", role: "owner" },
      ],
    });

  render(
    <MemoryRouter>
      <Groupes groupeId={1} />
    </MemoryRouter>
  );

  expect(await screen.findByText("321@test.com")).toBeInTheDocument();

  fireEvent.change(screen.getByRole("combobox"), { target: { value: "owner" } });

  expect(await screen.findByText("standard")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Supprimer Groupe" })).not.toBeInTheDocument();
  expect(screen.queryByText("Inviter un membre")).not.toBeInTheDocument();
});
  // Fin du composant Groupe
});
