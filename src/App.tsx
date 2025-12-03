import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Download, Search, Loader2, AlertCircle, CheckCircle2, Settings, Eye } from 'lucide-react';

interface Product {
  id: string;
  name: string;
  price: string;
  image: string;
  link: string;
  description: string;
  sku: string;
  scrapedAt: string;
  sourceUrl: string;
}

interface ScraperConfig {
  productSelector: string;
  nameSelector: string;
  priceSelector: string;
  imageSelector: string;
  linkSelector: string;
}

const ProductScraper = () => {
  const [urlsText, setUrlsText] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [progress, setProgress] = useState('');
  
  // Configuration personnalisable des sélecteurs
  const [config, setConfig] = useState<ScraperConfig>({
    productSelector: '.product-item, .product, [data-product], article',
    nameSelector: '.product-name, .product-title, h2, h3, .title',
    priceSelector: '.product-price, .price, [data-price], .amount',
    imageSelector: 'img',
    linkSelector: 'a',
  });

  const updateConfig = (key: keyof ScraperConfig, value: string) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  };

  const scrapeUrls = async () => {
    setLoading(true);
    setError('');
    setSuccess('');
    setProgress('');
    setProducts([]);

    const urls = urlsText.split('\n').map(u => u.trim()).filter(u => u.length > 0);

    if (urls.length === 0) {
      setError('Veuillez entrer au moins une URL.');
      setLoading(false);
      return;
    }

    const allProducts: Product[] = [];
    let successCount = 0;
    let errorCount = 0;

    try {
      for (let i = 0; i < urls.length; i++) {
        const currentUrl = urls[i];
        if (!currentUrl.startsWith('http')) {
          console.warn(`URL invalide ignorée: ${currentUrl}`);
          continue;
        }

        setProgress(`Scraping URL ${i + 1}/${urls.length}: ${currentUrl}`);

        try {
          // Utilisation d'un proxy CORS pour contourner les restrictions du navigateur
          const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(currentUrl)}`;
          
          const response = await fetch(proxyUrl);
          if (!response.ok) {
            throw new Error(`Erreur HTTP: ${response.status}`);
          }

          const html = await response.text();
          const parser = new DOMParser();
          const doc = parser.parseFromString(html, 'text/html');

          const productElements = doc.querySelectorAll(config.productSelector);
          
          if (productElements.length === 0) {
            console.warn(`Aucun produit trouvé sur ${currentUrl}`);
            // On continue sans erreur bloquante
          } else {
            let index = 0;
            let foundOnPage = 0;
            for (const element of productElements) {
              const product = extractProductData(element, index, currentUrl);
              if (product?.name) {
                allProducts.push(product);
                foundOnPage++;
              }
              index++;
            }
            if (foundOnPage > 0) successCount++;
          }
        } catch (err) {
          console.error(`Erreur scraping ${currentUrl}:`, err);
          errorCount++;
        }
      }

      if (allProducts.length === 0) {
        throw new Error('Aucune donnée produit valide extraite de toutes les URLs fournies.');
      }

      setProducts(allProducts);
      setSuccess(`✓ Terminé ! ${allProducts.length} produit(s) récupéré(s) depuis ${successCount} page(s). ${errorCount > 0 ? `(${errorCount} erreurs)` : ''}`);

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erreur lors du scraping';
      setError(errorMessage);
      console.error('Erreur de scraping:', err);
    } finally {
      setLoading(false);
      setProgress('');
    }
  };

  const extractProductData = (element: Element, _index: number, sourceUrl: string): Product | null => {
    try {
      // Extraction du nom
      const nameElement = element.querySelector(config.nameSelector);
      const name = nameElement?.textContent?.trim() || '';

      if (!name) return null;

      // Extraction du prix avec plusieurs méthodes
      const priceElement = element.querySelector(config.priceSelector);
      let price = priceElement?.textContent?.trim() || '';
      
      // Nettoyage et formatage du prix
      const priceRegex = /[\d\s.,]+/; // Escaped backslash for regex
      const priceMatch = priceRegex.exec(price);
      if (priceMatch) {
        price = priceMatch[0].trim().replaceAll(' ', '');
      } else {
        price = 'Prix non disponible';
      }

      // Extraction de l'image avec fallback
      const imageElement = element.querySelector(config.imageSelector) as HTMLImageElement;
      let image = imageElement?.getAttribute('src') || 
                  imageElement?.dataset?.src || 
                  imageElement?.dataset?.lazySrc ||
                  '';
      
      // Conversion en URL absolue
      if (image && !image.startsWith('http')) {
        try {
          const baseUrl = new URL(sourceUrl);
          image = new URL(image, baseUrl.origin).href;
        } catch (e) {
          console.warn('Erreur conversion URL image:', e);
        }
      }

      // Extraction du lien produit
      const linkElement = (element.querySelector(config.linkSelector) || element.closest('a')) as HTMLAnchorElement;
      let productLink = linkElement?.getAttribute('href') || '';
      
      if (productLink && !productLink.startsWith('http')) {
        try {
          const baseUrl = new URL(sourceUrl);
          productLink = new URL(productLink, baseUrl.origin).href;
        } catch (e) {
          console.warn('Erreur conversion URL lien:', e);
        }
      }

      // Extraction d'autres attributs potentiels
      const description = element.querySelector('.description, .product-description')?.textContent?.trim() || '';
      const sku = element.querySelector('[data-sku], .sku')?.textContent?.trim() || '';

      return {
        id: `product-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name,
        price,
        image: image || 'https://via.placeholder.com/200x200?text=Image+indisponible',
        link: productLink,
        description: description.substring(0, 150),
        sku,
        scrapedAt: new Date().toISOString(),
        sourceUrl
      };
    } catch (err) {
      console.error('Erreur extraction produit:', err);
      return null;
    }
  };

  const exportToJSON = () => {
    const exportData = {
      metadata: {
        scrapedAt: new Date().toISOString(),
        totalProducts: products.length,
        config: config,
      },
      products: products,
    };
    
    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const downloadUrl = URL.createObjectURL(dataBlob);
    
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `products_${Date.now()}.json`;
    link.click();
    
    URL.revokeObjectURL(downloadUrl);
  };

  const exportToCSV = () => {
    const headers = ['ID', 'Nom', 'Prix', 'Image URL', 'Lien produit', 'Description', 'SKU', 'Date scraping', 'URL Source'];
    const rows = products.map(p => [
      p.id,
      p.name,
      p.price,
      p.image,
      p.link,
      p.description,
      p.sku,
      p.scrapedAt,
      p.sourceUrl
    ]);
    
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replaceAll('"', '""')}"`).join(','))
    ].join('\n');
    
    const dataBlob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const downloadUrl = URL.createObjectURL(dataBlob);
    
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `products_${Date.now()}.csv`;
    link.click();
    
    URL.revokeObjectURL(downloadUrl);
  };

  const presetConfigs: Record<string, ScraperConfig> = {
    default: {
      productSelector: '.product-item, .product, [data-product], article',
      nameSelector: '.product-name, .product-title, h2, h3, .title',
      priceSelector: '.product-price, .price, [data-price], .amount',
      imageSelector: 'img',
      linkSelector: 'a',
    },
    shopify: {
      productSelector: '.product-card, .grid-product',
      nameSelector: '.product-card__title, .grid-product__title',
      priceSelector: '.product-card__price, .grid-product__price',
      imageSelector: 'img',
      linkSelector: 'a',
    },
    woocommerce: {
      productSelector: '.product, .type-product, .product-type-simple, .product-type-variable',
      nameSelector: '.woocommerce-loop-product__title, .product_title, h1.entry-title, .title, .product__title a',
      priceSelector: '.price, .amount',
      imageSelector: '.attachment-woocommerce_thumbnail, .wp-post-image',
      linkSelector: '.woocommerce-loop-product__link, a.woocommerce-LoopProduct-link, .product__title a',
    },
  };

  const loadPreset = (presetName: string) => {
    setConfig(presetConfigs[presetName]);
  };

  return (
    <div style={{ 
      minHeight: '100vh', 
      backgroundColor: 'var(--color-blanc)',
      padding: '2rem'
    }}>
      <style>{`
        :root {
          --color-marine: #1E2A38;
          --color-sauge: #A3B18A;
          --color-lin: #EAE3D2;
          --color-blanc: #F9F9F7;
          --color-graphite: #3B3B3B;
        }
        
        .custom-card {
          background-color: var(--color-blanc);
          border: 1px solid var(--color-lin);
          box-shadow: 0 2px 4px rgba(0,0,0,0.05);
        }
        
        .custom-button {
          background-color: var(--color-marine);
          color: var(--color-blanc);
          transition: all 0.2s;
        }
        
        .custom-button:hover:not(:disabled) {
          background-color: var(--color-graphite);
          transform: translateY(-1px);
        }
        
        .custom-button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        
        .custom-button-secondary {
          background-color: var(--color-sauge);
          color: var(--color-marine);
          transition: all 0.2s;
        }
        
        .custom-button-secondary:hover {
          opacity: 0.85;
          transform: translateY(-1px);
        }
        
        .product-card {
          background-color: var(--color-lin);
          border: 1px solid var(--color-sauge);
          transition: transform 0.2s, box-shadow 0.2s;
        }
        
        .product-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 4px 12px rgba(0,0,0,0.1);
        }
        
        .custom-input {
          border-color: var(--color-sauge);
        }
        
        .custom-input:focus {
          border-color: var(--color-marine);
          outline: none;
          ring: 2px;
          ring-color: var(--color-marine);
        }
        
        .preset-button {
          background-color: var(--color-lin);
          color: var(--color-marine);
          border: 1px solid var(--color-sauge);
          padding: 0.5rem 1rem;
          border-radius: 0.375rem;
          cursor: pointer;
          transition: all 0.2s;
        }
        
        .preset-button:hover {
          background-color: var(--color-sauge);
          color: var(--color-blanc);
        }
      `}</style>

      <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
        <Card className="custom-card mb-6">
          <CardHeader>
            <CardTitle style={{ color: 'var(--color-marine)', fontSize: '2rem' }}>
              🔍 Scraper de Produits Avancé
            </CardTitle>
            <CardDescription style={{ color: 'var(--color-graphite)', fontSize: '1rem' }}>
              Récupérez automatiquement les produits de plusieurs sites web avec configuration personnalisable
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="scraper" className="w-full">
              <TabsList className="grid w-full grid-cols-2 mb-4">
                <TabsTrigger value="scraper" style={{ color: 'var(--color-marine)' }}>
                  <Search className="mr-2 h-4 w-4" />
                  Scraper
                </TabsTrigger>
                <TabsTrigger value="config" style={{ color: 'var(--color-marine)' }}>
                  <Settings className="mr-2 h-4 w-4" />
                  Configuration
                </TabsTrigger>
              </TabsList>

              <TabsContent value="scraper">
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="urls" style={{ color: 'var(--color-marine)' }}>
                      URLs des sites à scraper (une par ligne)
                    </Label>
                    <div className="flex flex-col gap-2 mt-2">
                      <Textarea
                        id="urls"
                        placeholder="https://example.com/products&#10;https://example.org/shop"
                        value={urlsText}
                        onChange={(e) => setUrlsText(e.target.value)}
                        className="custom-input min-h-[100px]"
                        disabled={loading}
                      />
                      <Button
                        onClick={scrapeUrls}
                        disabled={loading || !urlsText.trim()}
                        className="custom-button w-full md:w-auto self-end"
                      >
                        {loading ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            {progress || 'Scraping...'}
                          </>
                        ) : (
                          <>
                            <Search className="mr-2 h-4 w-4" />
                            Lancer le scraping
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {error && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}

                  {success && (
                    <Alert style={{ 
                      backgroundColor: 'var(--color-sauge)', 
                      color: 'var(--color-marine)',
                      border: 'none'
                    }}>
                      <CheckCircle2 className="h-4 w-4" />
                      <AlertDescription>{success}</AlertDescription>
                    </Alert>
                  )}

                  {products.length > 0 && (
                    <div className="flex gap-2">
                      <Button
                        onClick={exportToJSON}
                        className="custom-button-secondary"
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Exporter JSON
                      </Button>
                      <Button
                        onClick={exportToCSV}
                        className="custom-button-secondary"
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Exporter CSV
                      </Button>
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="config">
                <div className="space-y-4">
                  <div>
                    <Label style={{ color: 'var(--color-marine)', marginBottom: '0.5rem', display: 'block' }}>
                      Presets
                    </Label>
                    <div className="flex gap-2 flex-wrap">
                      <button 
                        onClick={() => loadPreset('default')} 
                        className="preset-button"
                      >
                        Défaut
                      </button>
                      <button 
                        onClick={() => loadPreset('shopify')} 
                        className="preset-button"
                      >
                        Shopify
                      </button>
                      <button 
                        onClick={() => loadPreset('woocommerce')} 
                        className="preset-button"
                      >
                        WooCommerce
                      </button>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="productSelector" style={{ color: 'var(--color-marine)' }}>
                      Sélecteur de produit
                    </Label>
                    <Input
                      id="productSelector"
                      value={config.productSelector}
                      onChange={(e) => updateConfig('productSelector', e.target.value)}
                      className="custom-input mt-1"
                      placeholder=".product, .product-item"
                    />
                  </div>

                  <div>
                    <Label htmlFor="nameSelector" style={{ color: 'var(--color-marine)' }}>
                      Sélecteur de nom
                    </Label>
                    <Input
                      id="nameSelector"
                      value={config.nameSelector}
                      onChange={(e) => updateConfig('nameSelector', e.target.value)}
                      className="custom-input mt-1"
                      placeholder=".product-name, h2"
                    />
                  </div>

                  <div>
                    <Label htmlFor="priceSelector" style={{ color: 'var(--color-marine)' }}>
                      Sélecteur de prix
                    </Label>
                    <Input
                      id="priceSelector"
                      value={config.priceSelector}
                      onChange={(e) => updateConfig('priceSelector', e.target.value)}
                      className="custom-input mt-1"
                      placeholder=".price, .product-price"
                    />
                  </div>

                  <div>
                    <Label htmlFor="imageSelector" style={{ color: 'var(--color-marine)' }}>
                      Sélecteur d'image
                    </Label>
                    <Input
                      id="imageSelector"
                      value={config.imageSelector}
                      onChange={(e) => updateConfig('imageSelector', e.target.value)}
                      className="custom-input mt-1"
                      placeholder="img"
                    />
                  </div>

                  <div>
                    <Label htmlFor="linkSelector" style={{ color: 'var(--color-marine)' }}>
                      Sélecteur de lien
                    </Label>
                    <Input
                      id="linkSelector"
                      value={config.linkSelector}
                      onChange={(e) => updateConfig('linkSelector', e.target.value)}
                      className="custom-input mt-1"
                      placeholder="a"
                    />
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {products.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 style={{ 
                color: 'var(--color-marine)', 
                fontSize: '1.5rem', 
                fontWeight: 'bold'
              }}>
                <Eye className="inline mr-2 h-6 w-6" />
                Produits récupérés ({products.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {products.map((product) => (
                <Card key={product.id} className="product-card">
                  <CardContent className="p-4">
                    <img
                      src={product.image}
                      alt={product.name}
                      className="w-full h-48 object-cover rounded mb-3"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://via.placeholder.com/200x200?text=Image+indisponible';
                      }}
                    />
                    <h3 style={{ 
                      color: 'var(--color-marine)',
                      fontWeight: 'bold',
                      marginBottom: '0.5rem',
                      fontSize: '0.95rem',
                      minHeight: '2.4rem',
                      display: '-webkit-box',
                      WebkitLineClamp: '2',
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden'
                    }}>
                      {product.name}
                    </h3>
                    <p style={{ 
                      color: 'var(--color-sauge)',
                      fontSize: '1.25rem',
                      fontWeight: 'bold',
                      marginBottom: '0.5rem'
                    }}>
                      {product.price}
                    </p>
                    {product.sku && (
                      <p style={{ 
                        color: 'var(--color-graphite)',
                        fontSize: '0.75rem',
                        opacity: 0.7
                      }}>
                        SKU: {product.sku}
                      </p>
                    )}
                    {product.link && (
                      <a 
                        href={product.link} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        style={{
                          color: 'var(--color-marine)',
                          fontSize: '0.75rem',
                          textDecoration: 'underline',
                          display: 'block',
                          marginTop: '0.5rem'
                        }}
                      >
                        Voir le produit →
                      </a>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProductScraper;
