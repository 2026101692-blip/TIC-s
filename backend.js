(function () {
  "use strict";
  var settings = window.TICS_BACKEND || {};
  var validUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test((settings.url || "").trim());
  var validKey = typeof settings.publishableKey === "string" && settings.publishableKey.trim().length > 10;
  var libraryReady = Boolean(window.supabase && window.supabase.createClient);
  var client = validUrl && validKey && libraryReady
    ? window.supabase.createClient(settings.url.trim(), settings.publishableKey.trim(), {
      auth: {
        persistSession: !/\/(?:oficina(?:-legado)?\.html|index\.html)?$/.test(window.location.pathname),
        autoRefreshToken: !/\/(?:oficina(?:-legado)?\.html|index\.html)?$/.test(window.location.pathname),
        detectSessionInUrl: false,
        storageKey: /\/(?:admin|apresentador|estatisticas)\.html$/.test(window.location.pathname)
          ? "tics-museu-admin-session"
          : "tics-museu-visitor-session"
      }
    })
    : null;
  window.MUSEUM_API = {
    client: client,
    configured: Boolean(client),
    escape: function (value) {
      return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
        return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
      });
    },
    errorMessage: function (error) {
      if (!error) return "Ocorreu um erro inesperado.";
      return String(error.message || error.error_description || error || "Erro desconhecido");
    },
    imageUrl: function (path) {
      if (!client || !path) return "";
      return client.storage.from("museum-images").getPublicUrl(path).data.publicUrl;
    }
  };
}());
