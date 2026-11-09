defmodule Linkcheck.Fetcher do
  @moduledoc "Checks links over HTTP with OTP's own client."
  @behaviour Linkcheck.Prober

  alias Linkcheck.Response

  @timeout :timer.seconds(10)

  @impl true
  def head(url) do
    case request(:head, url) do
      # some servers refuse HEAD (405) or fail on it (5xx) but answer GET
      {:ok, code} when code == 405 or code >= 500 ->
        respond(url, request(:get, url))

      result ->
        respond(url, result)
    end
  end

  defp request(method, url) do
    options = [timeout: @timeout, autoredirect: false, ssl: ssl()]

    with {:ok, {{_version, code, _reason}, _headers, _body}} <-
           :httpc.request(method, {String.to_charlist(url), []}, options, []),
         do: {:ok, code}
  end

  defp respond(url, {:ok, code}),
    do: %Response{url: url, code: code, status: classify(code)}

  defp respond(url, {:error, _reason}), do: %Response{url: url, status: :error}

  defp classify(code) when code < 300, do: :ok
  defp classify(code) when code < 400, do: :redirect
  defp classify(_code), do: :broken

  # verify the server's certificate against the system's trusted roots
  defp ssl do
    [
      verify: :verify_peer,
      cacerts: :public_key.cacerts_get(),
      customize_hostname_check: [
        match_fun: :public_key.pkix_verify_hostname_match_fun(:https)
      ]
    ]
  end
end
