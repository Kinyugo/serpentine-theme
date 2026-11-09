# linkcheck (PHP)

Checks every link in a folder of Markdown files. PHP 8.3 with the bundled curl and DOM extensions: `curl_multi` runs
the requests concurrently.

```sh
composer install
php bin/linkcheck ../docs
```
