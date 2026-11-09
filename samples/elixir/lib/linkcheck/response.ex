defmodule Linkcheck.Response do
  @moduledoc "The outcome for one URL; `code` is nil when nothing answered."

  @type status :: :ok | :redirect | :broken | :error
  @type t :: %__MODULE__{url: String.t(), code: integer | nil, status: status}

  @enforce_keys [:url, :status]
  defstruct [:url, :code, :status]

  @spec failed?(t) :: boolean
  def failed?(%__MODULE__{status: status}), do: status in [:broken, :error]

  defimpl String.Chars do
    def to_string(%{code: code, url: url}), do: "#{code || "---"} #{url}"
  end
end
