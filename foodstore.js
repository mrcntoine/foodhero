/* foodstore.js */
/* Wized Legacy v1 compatible */

let language = "fr";

let auth1 = null;
let auth2 = null;
let BASE_CATEGORY_URL = null;
let BASE_PRODUCTS_URL = null;
let ENVIRONMENT = null;

const REQUEST_KEYS = {
  _TEST: "r.1.d",
  _PROD: "r.4.d",
};

const REQUEST_NAMES = {
  _TEST: "Get Stores_TEST",
  _PROD: "Get Stores_PROD",
};

function isEnglishPage() {
  return /\/en\b|&en\b|\?en\b/.test(window.location.href);
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function getValidStores(rawStores) {
  return safeArray(rawStores).filter((store) => {
    return store && store.id && store.name && store.address && store.address.street;
  });
}

function formatStoreAddress(address) {
  if (!address) return "";

  return [
    address.street,
    address.street2,
    address.city,
    address.state,
    address.postalCode,
  ]
    .filter(Boolean)
    .join(", ");
}

function setElementVisibility(element, isVisible) {
  if (!element) {
    console.error("Element is not valid.");
    return;
  }

  element.style.display = isVisible ? "flex" : "none";
}

function setElementVisibilityByBlock(element, isVisible) {
  if (!element) {
    console.error("Element is not valid.");
    return;
  }

  element.style.display = isVisible ? "block" : "none";
}

function removeGeneratedChildren(parent, templateId) {
  if (!parent) return;

  Array.from(parent.children).forEach((child) => {
    if (child.id !== templateId) {
      child.remove();
    }
  });
}

async function fetchData(url, username, password, lang = "fr") {
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: "Basic " + btoa(username + ":" + password),
      "accept-language": lang,
    },
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

async function fetchInitialStoresData(environment) {
  const requestName = REQUEST_NAMES[environment];
  const requestKey = REQUEST_KEYS[environment];

  if (!requestName || !requestKey) {
    console.error("Invalid Wized environment:", environment);
    return [];
  }

  await Wized.request.execute(requestName);

  const response = await Wized.data.get(requestKey);

  return response?.data?.data || [];
}

async function setupStores(rawStores, searchQuery = "", selectedStoreId = null) {
  const stores = getValidStores(rawStores).map((store) => {
    return {
      id: store.id,
      name: store.name || "",
      address: formatStoreAddress(store.address),
    };
  });

  const normalizedQuery = String(searchQuery || "").trim().toLowerCase();

  const filteredStores = normalizedQuery
    ? stores.filter((store) => {
        return (
          store.name.toLowerCase().includes(normalizedQuery) ||
          store.address.toLowerCase().includes(normalizedQuery)
        );
      })
    : stores;

  const storeList = document.getElementById("store-list-id");

  if (!storeList) {
    console.error("Missing element: #store-list-id");
    return;
  }

  removeGeneratedChildren(storeList, "stores-item-id-1");

  const template = document.getElementById("stores-item-id-1") || storeList.querySelector("li");

  if (!template) {
    console.error("Missing store template: #stores-item-id-1");
    return;
  }

  setElementVisibilityByBlock(template, false);

  filteredStores.forEach((store, index) => {
    const item = template.cloneNode(true);

    const nameElement = item.querySelector(".store-item-name");
    const addressElement = item.querySelector(".store-address");

    if (nameElement) nameElement.textContent = store.name;
    if (addressElement) addressElement.textContent = store.address;

    item.id = String(index + 2);
    item.setAttribute("data-store-id", store.id);

    item.classList.remove("selected-item");

    if (store.id === selectedStoreId) {
      item.classList.add("selected-item");
    }

    setElementVisibilityByBlock(item, true);

    item.addEventListener("click", async (event) => {
      const clickedItem = event.currentTarget;
      const storeId = clickedItem.getAttribute("data-store-id");

      if (!storeId) return;

      storeList.querySelectorAll(".selected-item").forEach((element) => {
        element.classList.remove("selected-item");
      });

      clickedItem.classList.add("selected-item");

      const params = new URLSearchParams(window.location.search);
      params.set("storeid", storeId);

      const newUrl = window.location.pathname + "?" + params.toString();
      window.history.replaceState({}, "", newUrl);

      resetProducts();

      const categories = await setupCategories(storeId);
      const firstCategoryId = categories.length > 0 ? categories[0].id : null;

      await setupProducts(storeId, firstCategoryId);
    });

    storeList.appendChild(item);
  });
}

async function setupCategories(storeId) {
  if (!storeId) return [];

  const url = BASE_CATEGORY_URL + String(storeId);
  const response = await fetchData(url, auth1, auth2, language);
  const categories = safeArray(response?.departments);

  const categoriesContainer = document.getElementById("all-categories-container-id");
  const emptyContainer = document.querySelector(".inventory-empty-container");
  const productsList = document.getElementById("products-list-id");

  const hasNoProducts = categories.every((category) => category.productCount === 0);

  if (categories.length === 0 || hasNoProducts) {
    if (emptyContainer) setElementVisibility(emptyContainer, true);
    if (categoriesContainer) categoriesContainer.style.display = "none";
    if (productsList) productsList.style.display = "none";

    return [];
  }

  if (emptyContainer) setElementVisibility(emptyContainer, false);
  if (categoriesContainer) categoriesContainer.style.display = "";
  if (productsList) productsList.style.display = "";

  if (!categoriesContainer) {
    console.error("Missing element: #all-categories-container-id");
    return [];
  }

  removeGeneratedChildren(categoriesContainer, "inventory-category-item");

  const template = document.getElementById("inventory-category-item");

  if (!template) {
    console.error("Missing category template: #inventory-category-item");
    return [];
  }

  setElementVisibility(template, false);

  let shouldSelectFirstCategory = true;
  const visibleCategories = [];

  categories.forEach((category) => {
    if (!category || category.productCount <= 0) return;

    const item = template.cloneNode(true);

    item.id = category.id;

    const imageElement = item.querySelector(".inventory-image-id");
    const textElement = item.querySelector(".category-item-text");

    if (imageElement) imageElement.src = category.logoUrl || "";
    if (textElement) textElement.textContent = category.name || "";

    item.setAttribute("data-catgoery-store-id", storeId);
    item.setAttribute("data-catgoery-id", category.id);

    item.classList.remove("selected-category");

    if (shouldSelectFirstCategory) {
      item.classList.add("selected-category");
      shouldSelectFirstCategory = false;
    }

    setElementVisibility(item, true);

    item.addEventListener("click", (event) => {
      const selectedItem = event.currentTarget;

      categoriesContainer.querySelectorAll(".selected-category").forEach((element) => {
        element.classList.remove("selected-category");
      });

      selectedItem.classList.add("selected-category");

      setupProducts(
        selectedItem.getAttribute("data-catgoery-store-id"),
        selectedItem.getAttribute("data-catgoery-id")
      );
    });

    categoriesContainer.appendChild(item);
    visibleCategories.push(category);
  });

  return visibleCategories;
}

async function setupProducts(storeId, categoryId) {
  const productsList = document.getElementById("products-list-id");

  if (!productsList) {
    console.error("Missing element: #products-list-id");
    return;
  }

  removeGeneratedChildren(productsList, "product-item-id");

  const template = document.getElementById("product-item-id");

  if (!template) {
    console.error("Missing product template: #product-item-id");
    return;
  }

  setElementVisibility(template, false);

  if (!storeId || !categoryId) return;

  const url = BASE_PRODUCTS_URL + String(storeId) + "/offers/" + String(categoryId);
  const response = await fetchData(url, auth1, auth2, language);
  const products = safeArray(response?.offers);

  products.forEach((product, index) => {
    if (!product) return;

    const item = template.cloneNode(true);

    const nameElement = item.querySelector(".product-text");
    const imageElement = item.querySelector(".product-image");
    const savedPriceElement = item.querySelector(".saved-price");
    const quantityElement = item.querySelector(".item-quantity");
    const discountElement = item.querySelector(".discount");
    const itemLeftElement = item.querySelector(".item-left");
    const pluralItemElement = item.querySelector(".plural-item");
    const newTagElement = item.querySelector(".new-tag");
    const discountPriceElement = item.querySelector(".no-touch-discounted");

    if (nameElement) nameElement.textContent = product.name || "";

    if (imageElement) {
      imageElement.src = product.logoUrl || "";
      imageElement.onerror = function () {
        imageElement.src =
          "https://assets-global.website-files.com/65562a444fb2baf4bb391d43/6557b148be298b64e1dd566c_FoodHero-Illustrations-Orange.svg";
      };
    }

    if (savedPriceElement) {
      savedPriceElement.textContent = Number.parseFloat(product.price || 0).toFixed(2);
    }

    if (quantityElement) {
      quantityElement.textContent = product.size || "";
    }

    if (discountElement) {
      discountElement.textContent = product.discount || "";
    }

    if (itemLeftElement) {
      itemLeftElement.textContent = product.itemLeft || "";
    }

    if (pluralItemElement && Number(product.itemLeft) < 2) {
      setElementVisibility(pluralItemElement, false);
    }

    if (newTagElement && !product.isNew) {
      setElementVisibility(newTagElement, false);
    }

    if (discountPriceElement) {
      discountPriceElement.textContent = Number.parseFloat(product.discountPrice || 0).toFixed(2);
    }

    item.id = String(index + 2);

    setElementVisibility(item, true);

    item.addEventListener("click", () => {
      const popupTrigger = document.querySelector(".popup-animation");

      if (popupTrigger) {
        popupTrigger.click();
      }
    });

    productsList.appendChild(item);
  });
}

function resetProducts() {
  const productsList = document.getElementById("products-list-id");

  if (!productsList) {
    console.error("Missing element: #products-list-id");
    return;
  }

  removeGeneratedChildren(productsList, "product-item-id");

  const template = document.getElementById("product-item-id");

  if (template) {
    setElementVisibility(template, false);
  }
}

async function initializeInventory() {
  const variables = await Wized.data.get("v");

  ENVIRONMENT = variables?.ENVIRONMENT_PROD === "Y" ? "_PROD" : "_TEST";

  auth1 = variables?.["BASIC_KEY" + ENVIRONMENT];
  auth2 = variables?.["BASIC_SECRET" + ENVIRONMENT];
  BASE_CATEGORY_URL = variables?.["BASE_CATEGORY_URL" + ENVIRONMENT];
  BASE_PRODUCTS_URL = variables?.["BASE_PRODUCTS_URL" + ENVIRONMENT];

  if (!auth1 || !auth2 || !BASE_CATEGORY_URL || !BASE_PRODUCTS_URL) {
    console.error("Missing required Wized variables.", {
      ENVIRONMENT,
      auth1: Boolean(auth1),
      auth2: Boolean(auth2),
      BASE_CATEGORY_URL: Boolean(BASE_CATEGORY_URL),
      BASE_PRODUCTS_URL: Boolean(BASE_PRODUCTS_URL),
    });

    return;
  }

  if (isEnglishPage()) {
    language = "en";
  }

  const rawStores = await fetchInitialStoresData(ENVIRONMENT);
  const validStores = getValidStores(rawStores);

  if (!validStores.length) {
    console.error("No valid stores found.");
    return;
  }

  const searchInput = document.getElementById("search");

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      setupStores(rawStores, searchInput.value);
    });
  }

  const params = new URLSearchParams(window.location.search);
  const storeIdFromUrl = params.get("storeid");

  const defaultStore =
    validStores.find((store) => store.id === storeIdFromUrl) || validStores[0];

  await setupStores(rawStores, "", defaultStore.id);

  const categories = await setupCategories(defaultStore.id);
  const firstCategoryId = categories.length > 0 ? categories[0].id : null;

  await setupProducts(defaultStore.id, firstCategoryId);
}

window.onload = async () => {
  try {
    await initializeInventory();
  } catch (error) {
    console.error("Inventory initialization failed:", error);
  }
};
