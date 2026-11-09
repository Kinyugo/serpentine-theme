defmodule Linkcheck.Prober do
  @moduledoc "Anything that can check one link."
  @callback head(url :: String.t()) :: Linkcheck.Response.t()
end
