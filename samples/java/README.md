# linkcheck (Java)

Checks every link in a folder of Markdown files. JDK 21 only: `java.net.http`, virtual threads, and the JDK's own HTML
parser (`HTMLEditorKit.ParserCallback.handleStartTag`) for links in raw HTML.

```sh
mvn -q package
java -cp target/classes com.example.linkcheck.Check ../docs
```
