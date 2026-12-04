import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Navigation } from "@/components/Navigation";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { products, type Product } from "@/data/products";
import { Calendar, MapPin, Users, Star } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

type ServiceField = {
  key: string;
  label: string;
  control: "text" | "number" | "select" | "textarea" | "checks";
  placeholder?: string;
  options?: string[];
};

type ServiceValue = string | string[];

const categoryLabels: Record<Product["category"], string> = {
  stationery: "Stationery & Design",
  gifts: "Gift Hampers",
  decoration: "Venue Decoration",
  corporate: "Corporate Solutions",
};

const isProductCategory = (value: string | null): value is Product["category"] =>
  value !== null && Object.prototype.hasOwnProperty.call(categoryLabels, value);

const categoryFields: Record<Product["category"], ServiceField[]> = {
  stationery: [
    { key: "quantity", label: "Approximate quantity", control: "number", placeholder: "For example, 150" },
    { key: "format", label: "Preferred format", control: "select", options: ["Printed", "Digital", "Printed + digital"] },
    { key: "paperFinish", label: "Paper and finish", control: "select", options: ["Premium textured paper", "Handmade paper", "Foil or metallic finish", "Letterpress", "Open to suggestions"] },
    { key: "designDirection", label: "Design direction", control: "textarea", placeholder: "Share colors, motifs, wording, and the style you have in mind." },
  ],
  gifts: [
    { key: "quantity", label: "Number of hampers or gifts", control: "number", placeholder: "For example, 75" },
    { key: "recipientGroup", label: "Who are the gifts for?", control: "select", options: ["Wedding guests", "Employees", "Clients", "Family and friends", "Other recipients"] },
    { key: "perGiftBudget", label: "Approximate budget per gift", control: "select", options: ["Under ₹1,000", "₹1,000–₹2,500", "₹2,500–₹5,000", "₹5,000–₹10,000", "Above ₹10,000", "Flexible"] },
    { key: "giftContents", label: "Preferred contents or theme", control: "textarea", placeholder: "Share preferred items, dietary needs, colors, or a theme." },
  ],
  decoration: [
    { key: "decorAreas", label: "Areas to be decorated", control: "checks", options: ["Entrance", "Stage or mandap", "Guest tables", "Floral arrangements", "Lighting", "Welcome signage"] },
    { key: "eventSetting", label: "Event setting", control: "select", options: ["Indoor", "Outdoor", "Indoor and outdoor", "Not decided"] },
    { key: "setupWindow", label: "Preferred setup time", control: "text", placeholder: "For example, the evening before the event" },
    { key: "venueGuidelines", label: "Venue rules or setup notes", control: "textarea", placeholder: "Share access times, restrictions, or special venue requirements." },
  ],
  corporate: [
    { key: "eventPurpose", label: "Event or project type", control: "select", options: ["Product launch", "Trade show or exhibition", "Award ceremony", "Employee recognition", "Corporate gifting", "Government event", "Other"] },
    { key: "audience", label: "Audience", control: "select", options: ["Employees", "Clients", "Partners", "Public attendees", "Government representatives", "Mixed audience"] },
    { key: "serviceScope", label: "Support required", control: "checks", options: ["Event planning", "Venue decor", "Branded stationery", "Corporate gifts", "Stage and AV coordination", "Guest management"] },
    { key: "brandRequirements", label: "Brand or procurement requirements", control: "textarea", placeholder: "Share brand guidelines, approval steps, or delivery requirements." },
  ],
};

const genericFields: ServiceField[] = [
  { key: "serviceScope", label: "What would you like us to create or arrange?", control: "textarea", placeholder: "Describe the service, products, or support you need." },
  { key: "quantityOrAudience", label: "Quantity or audience size", control: "text", placeholder: "Estimated number of items or attendees" },
];

const productDetailPrompts: Record<Product["category"], string> = {
  stationery: "Add the wording, names, language, print or digital format, and finishing details for this design.",
  gifts: "Share recipient preferences, must-have contents, dietary needs, and packaging details for this gift.",
  decoration: "Describe the spaces, theme, colors, materials, and setup details for this decoration.",
  corporate: "Share the audience, brand requirements, deliverables, and approval details for this solution.",
};

const servicePriorityOptions: Record<Product["category"], string[]> = {
  stationery: ["Visual direction and wording", "Print quality and paper", "Digital delivery", "Matching event pieces", "Personalization"],
  gifts: ["Gift contents and recipient fit", "Packaging and presentation", "Branding or custom message", "Bulk delivery", "Dietary or accessibility needs"],
  decoration: ["Theme and color palette", "Key spaces and focal points", "Flowers and materials", "Lighting and staging", "Installation timing"],
  corporate: ["Brand integration", "Guest or employee experience", "Planning and coordination", "Production and technical setup", "Approvals and procurement"],
};

const getRequestContextFields = (
  product: Product | undefined,
  requestedService: string | undefined,
  category: Product["category"] | null,
): ServiceField[] => {
  if (product) {
    return [
      {
        key: "productFeatures",
        label: `Which features of ${product.title} should we include?`,
        control: "checks",
        options: product.features,
      },
      {
        key: "productDetails",
        label: `Details for ${product.title}`,
        control: "textarea",
        placeholder: productDetailPrompts[product.category],
      },
    ];
  }

  if (requestedService) {
    return [
      {
        key: "servicePriorities",
        label: `What should we prioritize for ${requestedService}?`,
        control: "checks",
        options: category ? servicePriorityOptions[category] : ["Design direction", "Quantity or scope", "Venue or delivery", "Schedule and budget"],
      },
    ];
  }

  return [];
};

const initialFormData = {
  name: "",
  email: "",
  phone: "",
  company: "",
  eventDate: "",
  venue: "",
  guestCount: "",
  budget: "",
  occasion: "",
  customizations: "",
  additionalRequirements: "",
  urgentDelivery: false,
  includeBranding: false,
  includePackaging: false,
};

export const QuoteRequest = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState(initialFormData);
  const [serviceDetails, setServiceDetails] = useState<Record<string, ServiceValue>>({});

  const product = products.find((item) => item.id === id);
  const queryCategory = searchParams.get("category");
  const category = product?.category ?? (isProductCategory(queryCategory) ? queryCategory : null);
  const contextOccasion = searchParams.get("occasion") ?? "";
  const contextVenue = searchParams.get("venue") ?? "";
  const requestedService = searchParams.get("service")?.trim();
  const serviceName = product?.title ?? requestedService ?? "Custom Event & Service Request";
  const fields = [
    ...(category ? categoryFields[category] : genericFields),
    ...getRequestContextFields(product, requestedService, category),
  ];
  const occasionOptions = useMemo(
    () => Array.from(new Set([...(product?.occasion ?? []), contextOccasion, "wedding", "birthday", "corporate", "festival", "other"].filter(Boolean))),
    [product, contextOccasion],
  );

  useEffect(() => {
    setFormData((current) => ({
      ...current,
      occasion: contextOccasion || current.occasion,
      venue: contextVenue || current.venue,
    }));
    setServiceDetails({});
  }, [category, contextOccasion, contextVenue, id]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);

    const tailoredLines = fields.flatMap((field) => {
      const value = serviceDetails[field.key];
      const formatted = Array.isArray(value) ? value.join(", ") : value?.trim() ?? "";
      return formatted ? [`${field.label}: ${formatted}`] : [];
    });
    const additionalRequirements = [
      `Requested service: ${serviceName}`,
      category ? `Service category: ${categoryLabels[category]}` : null,
      ...tailoredLines,
      formData.additionalRequirements.trim()
        ? `Additional notes: ${formData.additionalRequirements.trim()}`
        : null,
    ].filter((line): line is string => Boolean(line)).join("\n");

    try {
      const { error } = await supabase
        .from("quotes")
        .insert({
          user_id: user?.id || null,
          product_id: product?.id || null,
          name: formData.name,
          email: formData.email,
          phone: formData.phone,
          company: formData.company || null,
          event_date: formData.eventDate || null,
          venue: formData.venue || null,
          guest_count: formData.guestCount ? Number.parseInt(formData.guestCount, 10) : null,
          budget: formData.budget || null,
          occasion: formData.occasion || null,
          customizations: formData.customizations || null,
          additional_requirements: additionalRequirements,
          urgent_delivery: formData.urgentDelivery,
          include_branding: formData.includeBranding,
          include_packaging: formData.includePackaging,
          status: "pending",
        });

      if (error) throw error;

      let notificationSent = true;
      try {
        const { error: emailError } = await supabase.functions.invoke("send-quote-email", {
          body: {
            name: formData.name,
            email: formData.email,
            phone: formData.phone,
            company: formData.company || undefined,
            service_name: serviceName,
            service_category: category ? categoryLabels[category] : undefined,
            occasion: formData.occasion || undefined,
            event_date: formData.eventDate || undefined,
            guest_count: formData.guestCount ? Number.parseInt(formData.guestCount, 10) : undefined,
            venue: formData.venue || undefined,
            budget: formData.budget || undefined,
            customizations: formData.customizations || undefined,
            additional_requirements: additionalRequirements,
          },
        });
        if (emailError) throw emailError;
      } catch (emailError) {
        notificationSent = false;
        console.error("Quote notification could not be sent:", emailError);
      }

      toast({
        title: notificationSent ? "Quote request saved" : "Quote request saved; email notice delayed",
        description: notificationSent
          ? "Your service requirements are saved, and our team has been notified."
          : "Your requirements are saved for our team, but the email notice could not be confirmed.",
      });
      setFormData(initialFormData);
      setServiceDetails({});
    } catch (error) {
      toast({
        title: "Failed to save quote request",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  if (id && !product) {
    return (
      <div className="min-h-screen">
        <Navigation />
        <main className="pt-16 flex items-center justify-center min-h-[80vh]">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-primary mb-4">Product Not Found</h1>
            <p className="text-muted-foreground">The product you requested is unavailable.</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const showCompany = category === "corporate" || category === "gifts";
  const showGuests = category === "decoration" || category === "corporate" || !category;
  const showBranding = category === "gifts" || category === "corporate" || category === "stationery";
  const showPackaging = category === "gifts" || category === "stationery";

  return (
    <div className="min-h-screen">
      <Navigation />
      <main className="pt-16">
        <section className="gradient-elegant py-8">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-3">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-primary">Request a Custom Quote</h1>
            <p className="text-lg text-muted-foreground">
              {product ? <>For <span className="font-semibold text-primary">{serviceName}</span></> : <>Tell us what you need for <span className="font-semibold text-primary">{serviceName}</span></>}
            </p>
            {category && <Badge variant="outline">{categoryLabels[category]}</Badge>}
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <Card>
                <CardHeader><CardTitle>Quote Details</CardTitle></CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit} className="space-y-7">
                    <section className="space-y-4">
                      <h2 className="text-lg font-semibold text-primary">Contact Information</h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="name">Full Name *</Label>
                          <Input id="name" autoComplete="name" value={formData.name} onChange={(event) => setFormData({ ...formData, name: event.target.value })} required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="email">Email Address *</Label>
                          <Input id="email" type="email" autoComplete="email" value={formData.email} onChange={(event) => setFormData({ ...formData, email: event.target.value })} required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="phone">Phone Number *</Label>
                          <Input id="phone" type="tel" autoComplete="tel" value={formData.phone} onChange={(event) => setFormData({ ...formData, phone: event.target.value })} required />
                        </div>
                        {showCompany && (
                          <div className="space-y-2">
                            <Label htmlFor="company">Company or Organization</Label>
                            <Input id="company" autoComplete="organization" value={formData.company} onChange={(event) => setFormData({ ...formData, company: event.target.value })} />
                          </div>
                        )}
                      </div>
                    </section>

                    <section className="space-y-4 border-t pt-6">
                      <h2 className="text-lg font-semibold text-primary">Event Details</h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="eventDate">Event Date</Label>
                          <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                            <Input id="eventDate" type="date" value={formData.eventDate} onChange={(event) => setFormData({ ...formData, eventDate: event.target.value })} className="pl-10" />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="occasion">Occasion</Label>
                          <Select value={formData.occasion} onValueChange={(value) => setFormData({ ...formData, occasion: value })}>
                            <SelectTrigger id="occasion"><SelectValue placeholder="Select occasion" /></SelectTrigger>
                            <SelectContent>
                              {occasionOptions.map((occasion) => <SelectItem key={occasion} value={occasion} className="capitalize">{occasion.replace(/-/g, " ")}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="venue">Venue or Location</Label>
                          <div className="relative">
                            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                            <Input id="venue" value={formData.venue} onChange={(event) => setFormData({ ...formData, venue: event.target.value })} className="pl-10" placeholder="City or venue name" />
                          </div>
                        </div>
                        {showGuests && (
                          <div className="space-y-2">
                            <Label htmlFor="guestCount">Expected Guest Count</Label>
                            <div className="relative">
                              <Users className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                              <Input id="guestCount" type="number" min="1" value={formData.guestCount} onChange={(event) => setFormData({ ...formData, guestCount: event.target.value })} className="pl-10" placeholder="Number of guests" />
                            </div>
                          </div>
                        )}
                      </div>
                    </section>

                    <section className="space-y-4 border-t pt-6">
                      <h2 className="text-lg font-semibold text-primary">{category ? `${categoryLabels[category]} Requirements` : "Service Requirements"}</h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {fields.map((field) => {
                          const currentValue = serviceDetails[field.key];
                          const textValue = typeof currentValue === "string" ? currentValue : "";
                          if (field.control === "checks") {
                            const selectedValues = Array.isArray(currentValue) ? currentValue : [];
                            return (
                              <div key={field.key} className="md:col-span-2 space-y-3">
                                <Label>{field.label}</Label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  {(field.options ?? []).map((option) => (
                                    <label key={option} className="flex items-center gap-2 text-sm">
                                      <Checkbox
                                        checked={selectedValues.includes(option)}
                                        onCheckedChange={(checked) => {
                                          const next = checked === true
                                            ? [...selectedValues, option]
                                            : selectedValues.filter((item) => item !== option);
                                          setServiceDetails({ ...serviceDetails, [field.key]: next });
                                        }}
                                      />
                                      {option}
                                    </label>
                                  ))}
                                </div>
                              </div>
                            );
                          }
                          return (
                            <div key={field.key} className={field.control === "textarea" ? "md:col-span-2 space-y-2" : "space-y-2"}>
                              <Label htmlFor={field.key}>{field.label}</Label>
                              {field.control === "select" ? (
                                <Select value={textValue} onValueChange={(value) => setServiceDetails({ ...serviceDetails, [field.key]: value })}>
                                  <SelectTrigger id={field.key}><SelectValue placeholder="Choose an option" /></SelectTrigger>
                                  <SelectContent>{(field.options ?? []).map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
                                </Select>
                              ) : field.control === "textarea" ? (
                                <Textarea id={field.key} rows={3} placeholder={field.placeholder} value={textValue} onChange={(event) => setServiceDetails({ ...serviceDetails, [field.key]: event.target.value })} />
                              ) : (
                                <Input id={field.key} type={field.control} min={field.control === "number" ? 1 : undefined} placeholder={field.placeholder} value={textValue} onChange={(event) => setServiceDetails({ ...serviceDetails, [field.key]: event.target.value })} />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    <section className="space-y-4 border-t pt-6">
                      <h2 className="text-lg font-semibold text-primary">Budget & Notes</h2>
                      <div className="space-y-2">
                        <Label htmlFor="budget">{category === "gifts" ? "Approximate total gift budget" : "Approximate project budget"}</Label>
                        <Select value={formData.budget} onValueChange={(value) => setFormData({ ...formData, budget: value })}>
                          <SelectTrigger id="budget"><SelectValue placeholder="Select budget range" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="under-50k">Under ₹50,000</SelectItem>
                            <SelectItem value="50k-1l">₹50,000–₹1,00,000</SelectItem>
                            <SelectItem value="1l-2l">₹1,00,000–₹2,00,000</SelectItem>
                            <SelectItem value="2l-5l">₹2,00,000–₹5,00,000</SelectItem>
                            <SelectItem value="5l-10l">₹5,00,000–₹10,00,000</SelectItem>
                            <SelectItem value="above-10l">Above ₹10,00,000</SelectItem>
                            <SelectItem value="flexible">Flexible</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="customizations">Personalization and customizations</Label>
                        <Textarea id="customizations" rows={4} value={formData.customizations} onChange={(event) => setFormData({ ...formData, customizations: event.target.value })} placeholder="Share colors, materials, messaging, or any finishing details." />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="additionalRequirements">Anything else we should know?</Label>
                        <Textarea id="additionalRequirements" rows={3} value={formData.additionalRequirements} onChange={(event) => setFormData({ ...formData, additionalRequirements: event.target.value })} placeholder="Add access, timing, delivery, or coordination details." />
                      </div>
                    </section>

                    <section className="space-y-3 border-t pt-6">
                      <h2 className="text-lg font-semibold text-primary">Additional Options</h2>
                      <label className="flex items-center gap-2 text-sm">
                        <Checkbox checked={formData.urgentDelivery} onCheckedChange={(checked) => setFormData({ ...formData, urgentDelivery: checked === true })} />
                        Urgent delivery or setup required
                      </label>
                      {showBranding && (
                        <label className="flex items-center gap-2 text-sm">
                          <Checkbox checked={formData.includeBranding} onCheckedChange={(checked) => setFormData({ ...formData, includeBranding: checked === true })} />
                          Include custom branding or logo
                        </label>
                      )}
                      {showPackaging && (
                        <label className="flex items-center gap-2 text-sm">
                          <Checkbox checked={formData.includePackaging} onCheckedChange={(checked) => setFormData({ ...formData, includePackaging: checked === true })} />
                          Premium packaging required
                        </label>
                      )}
                    </section>

                    <Button type="submit" className="w-full" disabled={loading}>
                      {loading ? "Saving request..." : "Submit Quote Request"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>

            <aside className="space-y-6">
              <Card>
                <CardContent className="p-4">
                  {product && (
                    <div className="aspect-video rounded-lg overflow-hidden mb-4">
                      <img src={product.images[0]} alt={product.title} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <h2 className="font-semibold text-primary mb-2">{serviceName}</h2>
                  <p className="text-sm text-muted-foreground mb-3">
                    {product?.description ?? "Our team will review your event, service, and product requirements before preparing a tailored response."}
                  </p>
                  {product && <p className="text-lg font-bold text-accent mb-4">{product.price}</p>}
                  {product && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-medium">Suitable occasions</h3>
                      <div className="flex flex-wrap gap-1">
                        {product.occasion.map((occasion) => <Badge key={occasion} variant="outline" className="text-xs capitalize">{occasion}</Badge>)}
                      </div>
                    </div>
                  )}
                  {contextVenue && <p className="text-sm text-muted-foreground mt-3">Venue type: {contextVenue.replace(/-/g, " ")}</p>}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <h2 className="font-semibold text-primary mb-3">Why Choose Us?</h2>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center gap-2"><Star className="w-3 h-3 fill-accent text-accent" />15+ Years Experience</div>
                    <div className="flex items-center gap-2"><Star className="w-3 h-3 fill-accent text-accent" />Custom Design Approach</div>
                    <div className="flex items-center gap-2"><Star className="w-3 h-3 fill-accent text-accent" />On-Time Delivery Planning</div>
                  </div>
                </CardContent>
              </Card>
            </aside>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};